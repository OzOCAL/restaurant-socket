<script setup lang="ts">
import type { RoleType } from "@fil-rouge/shared";
import type { UserDraft } from "../types/management";
import type { User } from "../types/restaurant";

defineProps<{
  user: User;
  users: User[];
  roleLabels: Record<RoleType, string>;
  newUser: Omit<UserDraft, "password"> & { password: string };
  userDraft: UserDraft;
  editingUserId: string | null;
  creatingUser: boolean;
}>();

defineEmits<{
  create: [];
  edit: [account: User];
  save: [account: User];
  cancel: [];
  toggleAccess: [account: User];
  delete: [account: User];
}>();
</script>

<template>
  <section class="management-page">
    <div class="welcome-row">
      <div>
        <p class="eyebrow">GESTION DES ACCÈS</p>
        <h1>Équipe</h1>
        <p class="muted">
          Créez les comptes et gérez les rôles et accès de l’équipe.
        </p>
      </div>
    </div>
    <section class="panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">NOUVEAU COMPTE</p>
          <h2>Ajouter un membre</h2>
        </div>
      </div>
      <form
        class="product-form team-create-form"
        @submit.prevent="$emit('create')"
      >
        <label>
          Nom d’utilisateur
          <input
            v-model.trim="newUser.username"
            autocomplete="off"
            minlength="3"
            maxlength="40"
            required
          />
        </label>
        <label>
          Mot de passe
          <input
            v-model="newUser.password"
            type="password"
            autocomplete="new-password"
            minlength="12"
            maxlength="128"
            required
          />
        </label>
        <label>
          Rôle
          <select v-model="newUser.role">
            <option value="Waiter">Service</option>
            <option value="Cook">Cuisine</option>
            <option value="Manager">Responsable</option>
          </select>
        </label>
        <button class="button button--primary" :disabled="creatingUser">
          {{ creatingUser ? "Création…" : "Créer le compte" }}
        </button>
      </form>
    </section>
    <section class="panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">COMPTES DU RESTAURANT</p>
          <h2>{{ users.length }} membre{{ users.length === 1 ? "" : "s" }}</h2>
        </div>
      </div>
      <p v-if="!users.length" class="muted">Aucun compte utilisateur.</p>
      <div v-else class="management-list">
        <article
          v-for="account in users"
          :key="account.id"
          class="management-row"
        >
          <form
            v-if="editingUserId === account.id"
            class="management-edit team-edit-form"
            @submit.prevent="$emit('save', account)"
          >
            <label>
              Nom d’utilisateur
              <input
                v-model.trim="userDraft.username"
                minlength="3"
                maxlength="40"
                required
              />
            </label>
            <label>
              Rôle
              <select
                v-model="userDraft.role"
                :disabled="account.id === user.id"
              >
                <option value="Waiter">Service</option>
                <option value="Cook">Cuisine</option>
                <option value="Manager">Responsable</option>
              </select>
            </label>
            <label>
              Nouveau mot de passe
              <span class="optional">(facultatif, 12 caractères minimum)</span>
              <input
                v-model="userDraft.password"
                type="password"
                minlength="12"
                maxlength="128"
                autocomplete="new-password"
              />
            </label>
            <div class="management-actions">
              <button class="button button--primary">Enregistrer</button>
              <button type="button" class="button" @click="$emit('cancel')">
                Annuler
              </button>
            </div>
          </form>
          <template v-else>
            <div>
              <strong>{{ account.username }}</strong>
              <p class="muted">
                {{ roleLabels[account.role] }} ·
                <span
                  :class="
                    account.isActive === false
                      ? 'access-disabled'
                      : 'access-enabled'
                  "
                >
                  {{
                    account.isActive === false
                      ? "Accès désactivé"
                      : "Accès actif"
                  }}
                </span>
              </p>
            </div>
            <div class="management-actions">
              <button class="button" @click="$emit('edit', account)">
                Modifier
              </button>
              <button
                v-if="account.id !== user.id"
                class="button"
                @click="$emit('toggle-access', account)"
              >
                {{ account.isActive === false ? "Réactiver" : "Désactiver" }}
              </button>
              <button
                v-if="account.id !== user.id"
                class="button button--danger"
                @click="$emit('delete', account)"
              >
                Supprimer
              </button>
            </div>
          </template>
        </article>
      </div>
    </section>
  </section>
</template>
