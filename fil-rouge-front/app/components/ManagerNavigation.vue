<script setup lang="ts">
defineProps<{ activePage: "service" | "menu" | "team" }>();
defineEmits<{ navigate: [page: "service" | "menu" | "team"] }>();
</script>

<template>
  <nav class="manager-nav" aria-label="Gestion">
    <button
      :class="{ 'manager-nav--active': activePage === 'service' }"
      @click="$emit('navigate', 'service')"
    >
      Service
    </button>
    <button
      :class="{ 'manager-nav--active': activePage === 'menu' }"
      @click="$emit('navigate', 'menu')"
    >
      Carte & cuisine
    </button>
    <button
      :class="{ 'manager-nav--active': activePage === 'team' }"
      @click="$emit('navigate', 'team')"
    >
      Équipe
    </button>
  </nav>
</template>
