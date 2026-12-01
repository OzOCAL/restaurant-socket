<script setup lang="ts">
const username = defineModel<string>("username", { required: true });
const password = defineModel<string>("password", { required: true });

defineProps<{ error: string; loading: boolean }>();
defineEmits<{ submit: [] }>();
</script>

<template>
  <section class="login-layout">
    <div class="login-copy">
      <p class="eyebrow">LE SERVICE, EN TEMPS RÉEL</p>
      <h1>Un service fluide commence ici.</h1>
      <p>
        Commandes, cuisine et équipe réunies dans un espace partagé et actualisé
        instantanément.
      </p>
      <div class="login-benefits">
        <span>01 <b>Suivez chaque commande</b></span>
        <span>02 <b>Coordonnez toute l’équipe</b></span>
        <span>03 <b>Gardez le service en mouvement</b></span>
      </div>
    </div>
    <form class="login-card" @submit.prevent="$emit('submit')">
      <p class="eyebrow">ESPACE ÉQUIPE</p>
      <h2>Bon retour parmi nous</h2>
      <p class="muted">Connectez-vous pour accéder au tableau de service.</p>
      <label>
        Nom d’utilisateur
        <input
          v-model="username"
          autocomplete="username"
          placeholder="Votre identifiant"
          required
        />
      </label>
      <label>
        Mot de passe
        <input
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="Votre mot de passe"
          required
        />
      </label>
      <p v-if="error" class="feedback feedback--error" role="alert">
        {{ error }}
      </p>
      <button class="button button--primary button--wide" :disabled="loading">
        {{ loading ? "Connexion…" : "Se connecter" }}
      </button>
    </form>
  </section>
</template>
