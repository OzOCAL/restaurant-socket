<script setup lang="ts">
import type { RoleType } from "@fil-rouge/shared";
import type { User } from "../types/restaurant";

defineProps<{
  user: User | null;
  connectionStatus: "connected" | "disconnected" | "connecting";
  roleLabels: Record<RoleType, string>;
}>();

defineEmits<{ logout: [] }>();
</script>

<template>
  <header class="topbar">
    <a class="brand" href="/" aria-label="Accueil">
      <span class="brand-mark">SC</span>
      <span>Socket <strong>Cooking</strong></span>
    </a>
    <div v-if="user" class="user-tools">
      <span
        class="connection"
        :class="`connection--${connectionStatus}`"
        aria-live="polite"
      >
        <span class="connection-dot" />
        {{
          connectionStatus === "connected"
            ? "En direct"
            : connectionStatus === "connecting"
              ? "Connexion…"
              : "Hors ligne"
        }}
      </span>
      <span class="user-name">{{ user.username }}</span>
      <span class="role-badge">{{ roleLabels[user.role] }}</span>
      <button class="button button--quiet" @click="$emit('logout')">
        Déconnexion
      </button>
    </div>
  </header>
</template>
