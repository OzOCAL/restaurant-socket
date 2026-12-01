<script setup lang="ts">
import type { ChatMessage, User } from "../types/restaurant";

defineProps<{
  user: User;
  connectionStatus: "connected" | "disconnected" | "connecting";
  selectedChannel: string;
  chatTitle: string;
  messages: ChatMessage[];
  messageDraft: string;
  dateTime: (value: string) => string;
}>();

defineEmits<{
  "update:messageDraft": [value: string];
  selectChannel: [channelId: string];
  sendMessage: [];
}>();
</script>

<template>
  <aside class="panel chat-panel">
    <div class="panel-heading">
      <div>
        <p class="eyebrow">ÉQUIPE RESTAURANT</p>
        <h2>Le fil d’équipe</h2>
      </div>
      <span class="chat-status" :class="`chat-status--${connectionStatus}`">
        {{ connectionStatus === "connected" ? "En ligne" : "Hors ligne" }}
      </span>
    </div>
    <div class="channel-tabs">
      <button
        :class="{
          'channel-tab--active': selectedChannel === 'restaurant-general',
        }"
        @click="$emit('selectChannel', 'restaurant-general')"
      >
        Général
      </button>
      <button
        v-if="selectedChannel.startsWith('order:')"
        class="channel-tab--active"
      >
        Commande
      </button>
    </div>
    <h3 class="chat-title">{{ chatTitle }}</h3>
    <div class="message-list" aria-live="polite">
      <div v-if="!messages.length" class="chat-empty">
        <span>✦</span>
        <p>La conversation commence ici.</p>
        <small>Partagez une information utile à l’équipe.</small>
      </div>
      <article
        v-for="message in messages"
        :key="message.id"
        class="message"
        :class="{ 'message--mine': message.author.id === user.id }"
      >
        <div class="message-meta">
          <b>{{ message.author.username }}</b>
          <time :datetime="message.createdAt">{{
            dateTime(message.createdAt)
          }}</time>
        </div>
        <p>{{ message.content }}</p>
      </article>
    </div>
    <form class="message-form" @submit.prevent="$emit('sendMessage')">
      <label class="visually-hidden" for="chat-message">Votre message</label>
      <textarea
        id="chat-message"
        :value="messageDraft"
        maxlength="2000"
        rows="2"
        placeholder="Écrire à l’équipe…"
        :disabled="connectionStatus !== 'connected'"
        @input="
          $emit(
            'update:messageDraft',
            ($event.target as HTMLTextAreaElement).value,
          )
        "
        @keydown.enter.exact.prevent="$emit('sendMessage')"
      />
      <button
        class="send-button"
        aria-label="Envoyer le message"
        :disabled="connectionStatus !== 'connected' || !messageDraft.trim()"
      >
        ↑
      </button>
    </form>
    <p class="chat-footnote">Restez concis, le service vous remercie.</p>
  </aside>
</template>
