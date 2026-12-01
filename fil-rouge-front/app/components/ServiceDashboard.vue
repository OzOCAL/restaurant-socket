<script setup lang="ts">
import type { Product, Order, User } from "../types/restaurant";

defineProps<{
  user: User;
  orders: Order[];
  products: Product[];
  connectionStatus: "connected" | "disconnected" | "connecting";
  selectedChannel: string;
  chatTitle: string;
  messages: import("../types/restaurant").ChatMessage[];
  messageDraft: string;
  statusLabels: Record<string, string>;
  quantities: Record<string, number>;
  tableNumber: number;
  orderComment: string;
  money: (amount: number) => string;
  dateTime: (value: string) => string;
  nextStatuses: (order: Order) => string[];
}>();

defineEmits<{
  updateOrder: [order: Order, status: string];
  selectChannel: [channelId: string];
  createOrder: [];
  "update:quantities": [value: Record<string, number>];
  "update:tableNumber": [value: number];
  "update:orderComment": [value: string];
  selectChannel: [channelId: string];
  sendMessage: [];
}>();

const activeOrders = (orders: Order[]) =>
  orders.filter(
    (order) => order.status !== "SERVED" && order.status !== "CANCELLED",
  );
</script>

<template>
  <section class="welcome-row">
    <div>
      <p class="eyebrow">TABLEAU DE SERVICE</p>
      <h1>Bonjour {{ user.username }}<span class="title-period">.</span></h1>
      <p class="muted">Voici ce qui se passe dans votre restaurant.</p>
    </div>
    <div class="summary-card">
      <span class="summary-number">{{ activeOrders(orders).length }}</span>
      <span
        >commande{{ activeOrders(orders).length === 1 ? "" : "s" }} en
        cours</span
      >
    </div>
  </section>
  <section class="dashboard-grid">
    <div class="main-column">
      <section class="panel">
        <div class="panel-heading">
          <div>
            <p class="eyebrow">SUIVI DU SERVICE</p>
            <h2>Commandes en cours</h2>
          </div>
          <span class="live-count"
            >{{ activeOrders(orders).length }} actives</span
          >
        </div>
        <div v-if="activeOrders(orders).length" class="orders-grid">
          <article
            v-for="order in activeOrders(orders)"
            :key="order.id"
            class="order-card"
          >
            <div class="order-card-heading">
              <div>
                <span class="table-label">TABLE</span>
                <h3>{{ order.tableNumber }}</h3>
              </div>
              <span
                class="status-pill"
                :class="`status--${order.status.toLowerCase()}`"
              >
                {{ statusLabels[order.status] }}
              </span>
            </div>
            <p class="order-meta">
              {{ dateTime(order.createdAt) }} · {{ order.waiter.username }}
            </p>
            <ul class="order-items">
              <li v-for="item in order.items" :key="item.id">
                <span
                  ><b>{{ item.quantity }}×</b> {{ item.name }}</span
                >
                <span>{{ money(item.lineTotal) }}</span>
              </li>
            </ul>
            <p v-if="order.comment" class="order-comment">
              <span>Note cuisine</span>{{ order.comment }}
            </p>
            <div class="order-card-footer">
              <strong>{{ money(order.totalPrice) }}</strong>
              <div class="order-actions">
                <button
                  v-for="status in nextStatuses(order)"
                  :key="status"
                  class="button"
                  :class="
                    status === 'CANCELLED'
                      ? 'button--danger'
                      : 'button--primary'
                  "
                  @click="$emit('updateOrder', order, status)"
                >
                  {{
                    status === "VALIDATED"
                      ? "Valider"
                      : status === "PREPARING"
                        ? "En préparation"
                        : status === "READY"
                          ? "Marquer prête"
                          : status === "SERVED"
                            ? "Servie"
                            : "Annuler"
                  }}
                </button>
                <button
                  class="button button--quiet"
                  @click="$emit('selectChannel', `order:${order.id}`)"
                >
                  Chat
                </button>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="empty-state">
          <span class="empty-icon">✓</span>
          <h3>Tout est à jour</h3>
          <p>Aucune commande en cours pour le moment.</p>
        </div>
      </section>
      <section
        v-if="user.role === 'Waiter' || user.role === 'Manager'"
        class="panel"
      >
        <div class="panel-heading">
          <div>
            <p class="eyebrow">PRISE DE COMMANDE</p>
            <h2>Nouvelle commande</h2>
          </div>
        </div>
        <form class="order-form" @submit.prevent="$emit('createOrder')">
          <label class="table-input">
            Numéro de table
            <input
              :value="tableNumber"
              type="number"
              min="1"
              required
              @input="
                $emit(
                  'update:tableNumber',
                  Number(($event.target as HTMLInputElement).value),
                )
              "
            />
          </label>
          <div class="menu-list">
            <label
              v-for="product in products"
              :key="product.id"
              class="menu-item"
            >
              <span>
                <b>{{ product.name }}</b>
                <small
                  >{{ product.category }} · {{ money(product.price) }}</small
                >
              </span>
              <input
                :value="quantities[product.id] ?? 0"
                aria-label="Quantité"
                type="number"
                min="0"
                max="99"
                placeholder="0"
                @input="
                  $emit('update:quantities', {
                    ...quantities,
                    [product.id]: Number(
                      ($event.target as HTMLInputElement).value,
                    ),
                  })
                "
              />
            </label>
            <p v-if="!products.length" class="muted">
              Aucun produit au menu. Demandez à un responsable d’en ajouter.
            </p>
          </div>
          <label>
            Note pour la cuisine <span class="optional">(facultatif)</span>
            <input
              :value="orderComment"
              maxlength="500"
              placeholder="Allergie, cuisson, précision…"
              @input="
                $emit(
                  'update:orderComment',
                  ($event.target as HTMLInputElement).value,
                )
              "
            />
          </label>
          <button class="button button--primary" :disabled="!products.length">
            Envoyer la commande
          </button>
        </form>
      </section>
    </div>
    <RestaurantChat
      :user="user"
      :connection-status="connectionStatus"
      :selected-channel="selectedChannel"
      :chat-title="chatTitle"
      :messages="messages"
      :message-draft="messageDraft"
      :date-time="dateTime"
      @update:message-draft="$emit('update:messageDraft', $event)"
      @select-channel="$emit('selectChannel', $event)"
      @send-message="$emit('sendMessage')"
    />
  </section>
</template>
