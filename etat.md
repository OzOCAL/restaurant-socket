# État du projet

Dernière mise à jour : 25 novembre 2026

## Vue d’ensemble

Le projet est un monorepo :

- `fil_rouge/` : API NestJS, Prisma, PostgreSQL, JWT, Socket.IO et Vitest ;
- `fil-rouge-front/` : interface Nuxt/Vue ;
- `shared/` : contrats Zod 4 et types TypeScript consommés par les deux
  applications.

Le README pédagogique décrit le tableau de commandes d’un restaurant et un chat
d’équipe. Une première version fonctionnelle de ce parcours est maintenant
présente.

## Backend

### Authentification et rôles

- `POST /auth/login` vérifie les mots de passe bcrypt et renvoie un JWT valable
  8 heures.
- `GET /auth/me` renvoie l’utilisateur authentifié sans son mot de passe.
- `POST /auth/users` permet au rôle `Manager` de créer des comptes.
- `GET /auth/users`, `PATCH /auth/users/:id` et `DELETE /auth/users/:id`
  permettent au responsable de gérer les membres, leurs rôles et leurs accès.
- Les comptes désactivés ne peuvent plus se connecter ni utiliser les routes
  protégées ; leurs sockets actifs sont déconnectés. Le dernier responsable
  actif et le compte du responsable connecté sont protégés.
- Les comptes associés à un historique de commandes ou de chat ne peuvent pas
  être supprimés ; leur accès peut être désactivé à la place.
- Le premier compte responsable peut être créé sur une base vide en définissant
  `BOOTSTRAP_MANAGER_USERNAME` et `BOOTSTRAP_MANAGER_PASSWORD`.
- `JWT_SECRET` est obligatoire et doit contenir au moins 32 caractères.
- Les gardes authentifient chaque requête protégée et appliquent les rôles côté
  serveur.

### Produits et commandes

- Le CRUD produits utilise Prisma et les schémas Zod partagés ; seuls les
  responsables peuvent créer, modifier ou supprimer les produits.
- Les rôles `Waiter` et `Manager` peuvent créer une commande à partir des prix
  actuels des produits. Le total est calculé par le serveur.
- `clientOrderId` et une contrainte unique par utilisateur rendent la création
  d’une commande idempotente.
- Les états suivent
  `PENDING → VALIDATED → PREPARING → READY → SERVED`. L’annulation est possible
  depuis `PENDING` ou `VALIDATED`.
- La cuisine peut valider les étapes de préparation ; le service peut marquer
  une commande prête comme servie ; le responsable peut effectuer toute
  transition autorisée.
- Les serveurs ne voient et ne modifient que leurs propres commandes. La cuisine
  et le responsable voient les commandes actives du restaurant.
- `expectedStatus` protège les transitions contre les modifications
  concurrentes.

Routes principales :

```text
POST   /auth/login
GET    /auth/me
POST   /auth/users
GET    /auth/users
PATCH  /auth/users/:id
DELETE /auth/users/:id
GET    /products
GET    /products/:id
POST   /products
PATCH  /products/:id
DELETE /products/:id
GET    /orders
GET    /orders/:id
POST   /orders
PATCH  /orders/:id/status
GET    /orders/updates?after=<eventId>
GET    /chat/messages?channelId=<channelId>
GET    /events
```

### Temps réel et chat

- Les événements métier sont enregistrés dans `realtime_events`.
- Socket.IO diffuse les commandes à la cuisine et au serveur ayant créé la
  commande ; la présence est diffusée aux utilisateurs connectés.
- Le chat persiste les messages, accepte le canal général et les canaux
  `order:<id>`, valide leur contenu avec Zod et déduplique avec
  `clientMessageId`.
- Le serveur vérifie l’accès au canal avant l’abonnement et l’envoi. Les
  serveurs ne peuvent ouvrir que les discussions de leurs propres commandes.
- Les messages sont limités à 2 000 caractères et l’envoi est limité à 12
  messages par socket sur 10 secondes.
- Le flux SSE `GET /events` et le long polling `GET /orders/updates` exposent
  également les événements, avec filtrage des commandes selon le rôle et le
  propriétaire.

## Package partagé

`shared/` exporte les schémas de création de produits et commandes, les statuts
de commande, les messages du chat, les utilisateurs et les rôles. Les entrées
sont validées à l’exécution côté serveur ; les mêmes contrats sont disponibles
au frontend.

## Frontend

L’application Nuxt remplace le starter par un tableau adaptatif comprenant :

- une page de connexion ;
- un tableau des commandes en cours, actualisé par Socket.IO ;
- la création de commandes pour le service et le responsable ;
- les actions de changement d’état adaptées au rôle ;
- les pages de gestion « Carte & cuisine » (CRUD produits) et « Équipe »
 (création, modification, suppression et désactivation des comptes) pour le
 responsable ;
- le chat général et le chat d’une commande ;
- un indicateur de connexion, la reconnexion Socket.IO et la resynchronisation
  des commandes et messages ;
- une interface en français avec affichage des prix, auteurs et dates.

Le jeton est conservé dans `sessionStorage` pour la durée de l’onglet.

## Base de données et Docker

- La migration initiale crée les utilisateurs, produits et commandes.
- `20261125190000_orders_realtime` ajoute les statuts et notes de commande, la
  clé d’idempotence, les messages et le journal des événements.
- `20261125200000_user_access` ajoute l’état actif/inactif des comptes.
- Le conteneur backend construit le package `shared`, génère Prisma, applique les
  migrations puis démarre NestJS.
- Le conteneur frontend construit aussi le package `shared`.
- Docker Compose expose PostgreSQL sur `5432`, l’API sur `3000` et l’interface
  sur `3001`.
- Le fichier `.env.example` à la racine contient les paramètres à copier dans
  `.env`. Le secret JWT et le mot de passe PostgreSQL doivent être remplacés.

## Vérifications effectuées

- `shared`: `npm run build` réussi ;
- backend: `npm run build`, `npm test` (8 tests), `npm run test:e2e` (5 tests),
  `npm run lint` et `npx prisma validate` réussis ;
- frontend: `npm run build` réussi ;
- `npm ci --dry-run` réussi dans les trois packages ;
- `docker compose config` et `docker compose build backend frontend` réussis.
- Les mises à jour compatibles de dépendances ont été appliquées ; l’audit
  backend ne signale plus de vulnérabilité critique.

Les tests e2e utilisent un faux Prisma ; aucune connexion à une vraie base ni
simulation de clients Socket.IO multiples n’a encore été testée.

## Limites et prochaines étapes

1. Le modèle ne contient pas encore d’entité restaurant : les salles temps réel
   utilisent actuellement l’espace unique `restaurant:default`.
2. Le journal des événements est persistant mais n’a pas encore de politique de
   rétention.
3. Les tests automatisés couvrent l’authentification, les rôles et certaines
   règles métier ; ajouter des tests d’intégration PostgreSQL, de transitions
   complètes, de reconnexion et d’isolation Socket.IO multi-clients.
4. Ajouter des tests d’intégration PostgreSQL pour les règles de suppression et
   de désactivation des comptes.
5. Si plusieurs instances backend sont déployées, configurer un adaptateur
   Socket.IO partagé et un stockage partagé de la présence.
6. La sécurité opérationnelle dépend du remplacement des valeurs d’exemple et
   de la configuration de secrets propres à l’environnement.
7. L’audit signale encore des vulnérabilités élevées transitives liées à Prisma
   6 et modérées dans l’arbre frontend ; leur résolution complète implique
   d’évaluer une montée majeure de Prisma et des mises à jour du framework, sans
   appliquer de mise à jour forcée non testée.
