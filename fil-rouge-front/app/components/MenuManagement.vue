<script setup lang="ts">
import type { Product } from "../types/restaurant";
import type { ProductDraft } from "../types/management";

defineProps<{
  products: Product[];
  newProduct: ProductDraft;
  productDraft: ProductDraft;
  editingProductId: string | null;
  money: (amount: number) => string;
}>();

defineEmits<{
  create: [];
  edit: [product: Product];
  save: [];
  cancel: [];
  delete: [product: Product];
}>();
</script>

<template>
  <section class="management-page">
    <div class="welcome-row">
      <div>
        <p class="eyebrow">CARTE DU RESTAURANT</p>
        <h1>Carte & cuisine</h1>
        <p class="muted">Gérez les plats et boissons proposés au service.</p>
      </div>
    </div>
    <section class="panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">NOUVELLE FICHE</p>
          <h2>Ajouter un produit à la carte</h2>
        </div>
      </div>
      <form class="product-form" @submit.prevent="$emit('create')">
        <label
          >Nom<input v-model="newProduct.name" required maxlength="100"
        /></label>
        <label>
          Catégorie
          <select v-model="newProduct.category">
            <option value="Starter">Entrée</option>
            <option value="Dish">Plat</option>
            <option value="Dessert">Dessert</option>
            <option value="Drink">Boisson</option>
          </select>
        </label>
        <label
          >Prix (€)<input
            v-model.number="newProduct.price"
            type="number"
            min="0.01"
            step="0.01"
            required
        /></label>
        <label class="product-description"
          >Description<input v-model="newProduct.description" maxlength="500"
        /></label>
        <button class="button button--primary">Ajouter à la carte</button>
      </form>
    </section>
    <section class="panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">CARTE ACTUELLE</p>
          <h2>
            {{ products.length }} référence{{
              products.length === 1 ? "" : "s"
            }}
          </h2>
        </div>
      </div>
      <p v-if="!products.length" class="muted">Aucun produit dans la carte.</p>
      <div v-else class="management-list">
        <article
          v-for="product in products"
          :key="product.id"
          class="management-row"
        >
          <form
            v-if="editingProductId === product.id"
            class="management-edit product-form"
            @submit.prevent="$emit('save')"
          >
            <label
              >Nom<input v-model="productDraft.name" required maxlength="100"
            /></label>
            <label>
              Catégorie
              <select v-model="productDraft.category">
                <option value="Starter">Entrée</option>
                <option value="Dish">Plat</option>
                <option value="Dessert">Dessert</option>
                <option value="Drink">Boisson</option>
              </select>
            </label>
            <label
              >Prix (€)<input
                v-model.number="productDraft.price"
                type="number"
                min="0.01"
                step="0.01"
                required
            /></label>
            <label
              >Description<input
                v-model="productDraft.description"
                maxlength="500"
            /></label>
            <div class="management-actions">
              <button class="button button--primary">Enregistrer</button>
              <button type="button" class="button" @click="$emit('cancel')">
                Annuler
              </button>
            </div>
          </form>
          <template v-else>
            <div>
              <strong>{{ product.name }}</strong>
              <p class="muted">
                {{ product.category }} · {{ money(product.price)
                }}<span v-if="product.description">
                  · {{ product.description }}</span
                >
              </p>
            </div>
            <div class="management-actions">
              <button class="button" @click="$emit('edit', product)">
                Modifier
              </button>
              <button
                class="button button--danger"
                @click="$emit('delete', product)"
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
