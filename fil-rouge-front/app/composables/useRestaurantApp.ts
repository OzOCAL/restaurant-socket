import { onMounted, onUnmounted, ref } from "vue";
import { io, type Socket } from "socket.io-client";
import type { RoleType } from "@fil-rouge/shared";
import type { ChatMessage, Order, Product, User } from "../types/restaurant";
import {
  ApiError,
  realtimeErrorMessage,
  toFrenchErrorMessage,
} from "../utils/api-error";

export function useRestaurantApp() {
  const config = useRuntimeConfig();
  const apiBase = config.public.apiBase as string;
  const token = ref("");
  const user = ref<User | null>(null);
  const username = ref("");
  const password = ref("");
  const products = ref<Product[]>([]);
  const orders = ref<Order[]>([]);
  const messages = ref<ChatMessage[]>([]);
  const selectedChannel = ref("restaurant-general");
  const activePage = ref<"service" | "menu" | "team">("service");
  const messageDraft = ref("");
  const tableNumber = ref(1);
  const orderComment = ref("");
  const quantities = ref<Record<string, number>>({});
  const connectionStatus = ref<"connected" | "disconnected" | "connecting">(
    "disconnected",
  );
  const loading = ref(false);
  const error = ref("");
  const notice = ref("");
  const newProduct = ref({
    name: "",
    description: "",
    price: 0,
    category: "Dish",
  });
  const newUser = ref({
    username: "",
    password: "",
    role: "Waiter" as RoleType,
  });
  const creatingUser = ref(false);
  const managedUsers = ref<User[]>([]);
  const editingUserId = ref<string | null>(null);
  const userDraft = ref({
    username: "",
    role: "Waiter" as RoleType,
    password: "",
  });
  const productDraft = ref({
    name: "",
    description: "",
    price: 0,
    category: "Dish",
  });
  const editingProductId = ref<string | null>(null);

  let socket: Socket | null = null;
  let pendingOrderId: string | null = null;
  const channelAccessError = "Accès à la discussion refusé.";

  const roleLabels: Record<string, string> = {
    Manager: "Responsable",
    Cook: "Cuisine",
    Waiter: "Service",
  };
  const statusLabels: Record<string, string> = {
    PENDING: "À valider",
    VALIDATED: "Validée",
    PREPARING: "En préparation",
    READY: "Prête",
    SERVED: "Servie",
    CANCELLED: "Annulée",
  };
  const activeOrders = () =>
    orders.value.filter(
      (order) => order.status !== "SERVED" && order.status !== "CANCELLED",
    );
  const chatTitle = () =>
    selectedChannel.value === "restaurant-general"
      ? "Discussion générale"
      : `Discussion · commande ${selectedChannel.value.slice("order:".length)}`;

  async function request<T>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    const headers = new Headers(options.headers);
    if (token.value) headers.set("Authorization", `Bearer ${token.value}`);
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${apiBase}${path}`, { ...options, headers });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const message =
        typeof body?.message === "string"
          ? body.message
          : `Erreur HTTP ${response.status}`;
      throw new ApiError(message, response.status);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  function disconnectSocket() {
    socket?.disconnect();
    socket = null;
    connectionStatus.value = "disconnected";
  }

  function handleChannelJoinResult(
    result?: {
      accepted?: boolean;
      errorCode?: string;
    },
    channelId = selectedChannel.value,
  ) {
    if (channelId !== selectedChannel.value) return;

    if (result?.accepted === false) {
      if (
        result.errorCode === "CHANNEL_NOT_FOUND" ||
        result.errorCode === "INVALID_CHANNEL"
      ) {
        if (!channelId.startsWith("order:")) return;
        selectedChannel.value = "restaurant-general";
        messages.value = [];
        error.value = "";
        void loadMessages("restaurant-general");
        return;
      }
      error.value =
        result.errorCode === "CHANNEL_UNAVAILABLE"
          ? "La discussion est temporairement indisponible."
          : channelAccessError;
    } else if (
      result?.accepted === true &&
      error.value === channelAccessError
    ) {
      error.value = "";
    }
  }

  function connectSocket() {
    disconnectSocket();
    connectionStatus.value = "connecting";
    socket = io(apiBase, {
      auth: { token: token.value },
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      connectionStatus.value = "connected";
      joinSelectedChannel();
      void loadDashboard().catch((reason: unknown) => {
        error.value = toFrenchErrorMessage(reason, "Actualisation impossible.");
      });
      void loadMessages(selectedChannel.value);
    });
    socket.on("disconnect", () => {
      connectionStatus.value = "disconnected";
    });
    socket.on("connect_error", () => {
      connectionStatus.value = "disconnected";
      error.value = "Connexion temps réel impossible. Vérifiez le serveur.";
    });
    socket.on("order:created", (order: Order) => {
      upsertOrder(order);
      notice.value = `Nouvelle commande · table ${order.tableNumber}`;
    });
    socket.on(
      "order:status-updated",
      (event: { orderId: string; status: string }) => {
        const order = orders.value.find((item) => item.id === event.orderId);
        if (order) order.status = event.status;
      },
    );
    socket.on("chat:message:created", (message: ChatMessage) => {
      if (message.channelId === selectedChannel.value) appendMessage(message);
    });
  }

  function upsertOrder(order: Order) {
    const existingIndex = orders.value.findIndex(
      (item) => item.id === order.id,
    );
    if (existingIndex < 0) {
      orders.value.unshift(order);
    } else {
      orders.value[existingIndex] = order;
    }
  }

  function appendMessage(message: ChatMessage) {
    if (messages.value.some((item) => item.id === message.id)) return;
    messages.value.push(message);
  }

  async function loadDashboard() {
    const [loadedProducts, loadedOrders] = await Promise.all([
      request<Product[]>("/products"),
      request<Order[]>("/orders"),
    ]);
    products.value = loadedProducts;
    orders.value = loadedOrders;
  }

  async function openPage(page: "service" | "menu" | "team") {
    activePage.value = page;
    error.value = "";
    notice.value = "";
    if (page === "team") {
      try {
        managedUsers.value = await request<User[]>("/auth/users");
      } catch (reason) {
        error.value = toFrenchErrorMessage(
          reason,
          "Chargement de l’équipe impossible.",
        );
      }
    }
    if (page === "menu") {
      try {
        products.value = await request<Product[]>("/products");
      } catch (reason) {
        error.value = toFrenchErrorMessage(
          reason,
          "Chargement de la carte impossible.",
        );
      }
    }
  }

  async function login() {
    loading.value = true;
    error.value = "";
    notice.value = "";
    selectedChannel.value = "restaurant-general";
    messages.value = [];
    try {
      const result = await request<{ accessToken: string; user: User }>(
        "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            username: username.value,
            password: password.value,
          }),
        },
      );
      token.value = result.accessToken;
      user.value = result.user;
      sessionStorage.setItem("restaurant-token", token.value);
      await loadDashboard();
      connectSocket();
    } catch (reason) {
      error.value = toFrenchErrorMessage(reason, "Connexion impossible.");
    } finally {
      loading.value = false;
    }
  }

  async function restoreSession() {
    const storedToken = sessionStorage.getItem("restaurant-token");
    if (!storedToken) return;
    token.value = storedToken;
    try {
      user.value = await request<User>("/auth/me");
      await loadDashboard();
      connectSocket();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        sessionStorage.removeItem("restaurant-token");
        token.value = "";
        error.value = "Votre session a expiré. Veuillez vous reconnecter.";
        return;
      }
      error.value = toFrenchErrorMessage(
        reason,
        "Restauration de session impossible.",
      );
    }
  }

  function logout() {
    disconnectSocket();
    sessionStorage.removeItem("restaurant-token");
    token.value = "";
    user.value = null;
    activePage.value = "service";
    selectedChannel.value = "restaurant-general";
    error.value = "";
    notice.value = "";
    products.value = [];
    orders.value = [];
    messages.value = [];
    messageDraft.value = "";
  }

  async function createOrder() {
    if (!user.value) return;
    const items = Object.entries(quantities.value)
      .filter(([, quantity]) => quantity > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    if (!items.length) {
      error.value = "Ajoutez au moins un produit à la commande.";
      return;
    }

    error.value = "";
    try {
      pendingOrderId ??= crypto.randomUUID();
      const order = await request<Order>("/orders", {
        method: "POST",
        body: JSON.stringify({
          clientOrderId: pendingOrderId,
          tableNumber: tableNumber.value,
          items,
          comment: orderComment.value || undefined,
        }),
      });
      upsertOrder(order);
      pendingOrderId = null;
      selectedChannel.value = `order:${order.id}`;
      await loadMessages(selectedChannel.value);
      joinSelectedChannel();
      quantities.value = {};
      orderComment.value = "";
      notice.value = `Commande créée pour la table ${order.tableNumber}.`;
    } catch (reason) {
      error.value = toFrenchErrorMessage(
        reason,
        "Création de commande impossible.",
      );
    }
  }

  function nextStatuses(order: Order): string[] {
    if (user.value?.role === "Manager") {
      const transitions: Record<string, string[]> = {
        PENDING: ["VALIDATED", "CANCELLED"],
        VALIDATED: ["PREPARING", "CANCELLED"],
        PREPARING: ["READY"],
        READY: ["SERVED"],
      };
      return transitions[order.status] ?? [];
    }
    if (user.value?.role === "Cook") {
      if (order.status === "VALIDATED") return ["PREPARING"];
      if (order.status === "PREPARING") return ["READY"];
    }
    if (user.value?.role === "Waiter" && order.status === "READY")
      return ["SERVED"];
    return [];
  }

  async function updateOrder(order: Order, requestedStatus: string) {
    error.value = "";
    try {
      const updated = await request<Order>(`/orders/${order.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedStatus: order.status,
          requestedStatus,
        }),
      });
      upsertOrder(updated);
    } catch (reason) {
      error.value = toFrenchErrorMessage(reason, "Mise à jour impossible.");
      await loadDashboard();
    }
  }

  async function createProduct() {
    error.value = "";
    try {
      const product = await request<Product>("/products", {
        method: "POST",
        body: JSON.stringify(newProduct.value),
      });
      products.value.push(product);
      newProduct.value = {
        name: "",
        description: "",
        price: 0,
        category: "Dish",
      };
      notice.value = "Produit ajouté au menu.";
    } catch (reason) {
      error.value = toFrenchErrorMessage(
        reason,
        "Création du produit impossible.",
      );
    }
  }

  function startEditingProduct(product: Product) {
    editingProductId.value = product.id;
    productDraft.value = {
      name: product.name,
      description: product.description,
      price: product.price,
      category: product.category,
    };
  }

  async function saveProduct() {
    if (!editingProductId.value) return;
    try {
      const updated = await request<Product>(
        `/products/${editingProductId.value}`,
        {
          method: "PATCH",
          body: JSON.stringify(productDraft.value),
        },
      );
      const index = products.value.findIndex(
        (product) => product.id === updated.id,
      );
      if (index >= 0) products.value[index] = updated;
      editingProductId.value = null;
      notice.value = "La fiche du plat a été mise à jour.";
      error.value = "";
    } catch (reason) {
      error.value = toFrenchErrorMessage(reason, "Modification impossible.");
    }
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Supprimer « ${product.name} » de la carte ?`)) return;
    try {
      await request<void>(`/products/${product.id}`, { method: "DELETE" });
      products.value = products.value.filter((item) => item.id !== product.id);
      notice.value = "Le plat a été supprimé de la carte.";
      error.value = "";
    } catch (reason) {
      error.value = toFrenchErrorMessage(reason, "Suppression impossible.");
    }
  }

  async function createUser() {
    if (user.value?.role !== "Manager" || creatingUser.value) return;
    error.value = "";
    notice.value = "";
    creatingUser.value = true;
    try {
      const createdUser = await request<User>("/auth/users", {
        method: "POST",
        body: JSON.stringify(newUser.value),
      });
      managedUsers.value.push({ ...createdUser, isActive: true });
      newUser.value = { username: "", password: "", role: "Waiter" };
      notice.value = `Le compte ${createdUser.username} a été créé (${roleLabels[createdUser.role]}).`;
    } catch (reason) {
      error.value = toFrenchErrorMessage(
        reason,
        "Création du compte impossible.",
      );
    } finally {
      creatingUser.value = false;
    }
  }

  function startEditingUser(account: User) {
    editingUserId.value = account.id;
    userDraft.value = {
      username: account.username,
      role: account.role,
      password: "",
    };
  }

  async function saveUser(account: User) {
    try {
      const { password: newPassword, ...userChanges } = userDraft.value;
      const updated = await request<User>(`/auth/users/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...userChanges,
          ...(newPassword && { password: newPassword }),
        }),
      });
      const index = managedUsers.value.findIndex(
        (item) => item.id === account.id,
      );
      if (index >= 0) managedUsers.value[index] = updated;
      if (user.value?.id === account.id)
        user.value = { ...user.value, ...updated };
      editingUserId.value = null;
      notice.value = `Le compte ${updated.username} a été mis à jour.`;
      error.value = "";
    } catch (reason) {
      error.value = toFrenchErrorMessage(reason, "Modification impossible.");
    }
  }

  async function toggleUserAccess(account: User) {
    const isActive = account.isActive !== false;
    try {
      const updated = await request<User>(`/auth/users/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !isActive }),
      });
      const index = managedUsers.value.findIndex(
        (item) => item.id === account.id,
      );
      if (index >= 0) managedUsers.value[index] = updated;
      notice.value = updated.isActive
        ? `L’accès de ${updated.username} a été rétabli.`
        : `L’accès de ${updated.username} a été désactivé.`;
      error.value = "";
    } catch (reason) {
      error.value = toFrenchErrorMessage(
        reason,
        "Modification d’accès impossible.",
      );
    }
  }

  async function deleteUser(account: User) {
    if (
      !window.confirm(
        `Supprimer le compte « ${account.username} » ? Si son historique est conservé, désactivez plutôt son accès.`,
      )
    ) {
      return;
    }
    try {
      await request<void>(`/auth/users/${account.id}`, { method: "DELETE" });
      managedUsers.value = managedUsers.value.filter(
        (item) => item.id !== account.id,
      );
      notice.value = `Le compte ${account.username} a été supprimé.`;
      error.value = "";
    } catch (reason) {
      error.value = toFrenchErrorMessage(reason, "Suppression impossible.");
    }
  }

  async function loadMessages(channelId: string) {
    try {
      const loadedMessages = await request<ChatMessage[]>(
        `/chat/messages?channelId=${encodeURIComponent(channelId)}`,
      );
      if (channelId === selectedChannel.value) messages.value = loadedMessages;
    } catch (reason) {
      if (channelId === selectedChannel.value) {
        error.value = toFrenchErrorMessage(
          reason,
          "Chargement du chat impossible.",
        );
      }
    }
  }

  function joinSelectedChannel() {
    if (!socket?.connected) return;
    const channelId = selectedChannel.value;
    if (channelId === "restaurant-general") return;
    if (error.value === channelAccessError) error.value = "";
    socket.emit("chat:channel:join", channelId, (result) => {
      handleChannelJoinResult(result, channelId);
    });
  }

  async function selectChannel(channelId: string) {
    selectedChannel.value = channelId;
    await loadMessages(channelId);
    joinSelectedChannel();
  }

  function sendMessage() {
    if (!socket?.connected || !messageDraft.value.trim()) return;
    const payload = {
      type: "chat:message:create",
      clientMessageId: crypto.randomUUID(),
      channelId: selectedChannel.value,
      content: messageDraft.value.trim(),
    };
    socket.emit(
      "chat:message:create",
      payload,
      (acknowledgement: {
        accepted: boolean;
        errorCode?: string;
        message?: ChatMessage;
      }) => {
        if (!acknowledgement?.accepted) {
          error.value = realtimeErrorMessage(acknowledgement?.errorCode);
          return;
        }
        if (acknowledgement.message) appendMessage(acknowledgement.message);
        messageDraft.value = "";
      },
    );
  }

  function money(amount: number) {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
    }).format(amount);
  }

  function dateTime(value: string) {
    return new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(value));
  }

  onMounted(restoreSession);
  onUnmounted(disconnectSocket);

  return {
    token,
    user,
    username,
    password,
    products,
    orders,
    messages,
    selectedChannel,
    activePage,
    messageDraft,
    tableNumber,
    orderComment,
    quantities,
    connectionStatus,
    loading,
    error,
    notice,
    newProduct,
    newUser,
    creatingUser,
    managedUsers,
    editingUserId,
    userDraft,
    productDraft,
    editingProductId,
    roleLabels,
    statusLabels,
    activeOrders,
    chatTitle,
    disconnectSocket,
    login,
    logout,
    createOrder,
    nextStatuses,
    updateOrder,
    createProduct,
    startEditingProduct,
    saveProduct,
    deleteProduct,
    createUser,
    startEditingUser,
    saveUser,
    toggleUserAccess,
    deleteUser,
    openPage,
    selectChannel,
    sendMessage,
    money,
    dateTime,
  };
}
