<script setup lang="ts">
import { useRestaurantApp } from "../composables/useRestaurantApp";

const {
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
} = useRestaurantApp();
</script>

<template>
  <main class="page-shell">
    <AppHeader
      :user="user"
      :connection-status="connectionStatus"
      :role-labels="roleLabels"
      @logout="logout"
    />

    <LoginForm
      v-if="!user"
      v-model:username="username"
      v-model:password="password"
      :error="error"
      :loading="loading"
      @submit="login"
    />

    <template v-else>
      <ManagerNavigation
        v-if="user.role === 'Manager'"
        :active-page="activePage"
        @navigate="openPage"
      />

      <p v-if="error" class="feedback feedback--error" role="alert">
        {{ error }}
      </p>
      <p v-if="notice" class="feedback feedback--success" role="status">
        {{ notice }}
        <button aria-label="Fermer" @click="notice = ''">×</button>
      </p>

      <ServiceDashboard
        v-if="activePage === 'service'"
        :user="user"
        :orders="orders"
        :products="products"
        :status-labels="statusLabels"
        :quantities="quantities"
        :table-number="tableNumber"
        :order-comment="orderComment"
        :connection-status="connectionStatus"
        :selected-channel="selectedChannel"
        :chat-title="chatTitle()"
        :messages="messages"
        :message-draft="messageDraft"
        :money="money"
        :date-time="dateTime"
        :next-statuses="nextStatuses"
        @update-order="updateOrder"
        @select-channel="selectChannel"
        @create-order="createOrder"
        @update:quantities="quantities = $event"
        @update:table-number="tableNumber = $event"
        @update:order-comment="orderComment = $event"
        @update:message-draft="messageDraft = $event"
        @send-message="sendMessage"
      />
      <MenuManagement
        v-if="user.role === 'Manager' && activePage === 'menu'"
        :products="products"
        :new-product="newProduct"
        :product-draft="productDraft"
        :editing-product-id="editingProductId"
        :money="money"
        @create="createProduct"
        @edit="startEditingProduct"
        @save="saveProduct"
        @cancel="editingProductId = null"
        @delete="deleteProduct"
      />
      <TeamManagement
        v-if="user.role === 'Manager' && activePage === 'team'"
        :user="user"
        :users="managedUsers"
        :role-labels="roleLabels"
        :new-user="newUser"
        :user-draft="userDraft"
        :editing-user-id="editingUserId"
        :creating-user="creatingUser"
        @create="createUser"
        @edit="startEditingUser"
        @save="saveUser"
        @cancel="editingUserId = null"
        @toggle-access="toggleUserAccess"
        @delete="deleteUser"
      />
    </template>
    <footer class="footer">
      Maison Service <span>·</span> Un service bien orchestré.
    </footer>
  </main>
</template>
