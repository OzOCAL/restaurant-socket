export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const knownApiMessages: Record<string, string> = {
  "Invalid username or password": "Identifiant ou mot de passe incorrect.",
  "Username is already in use": "Cet identifiant est déjà utilisé.",
  "At least one active manager must remain":
    "Il doit rester au moins un responsable actif.",
  "You cannot disable or change your own role":
    "Vous ne pouvez pas désactiver votre compte ni modifier votre propre rôle.",
  "You cannot delete your own account":
    "Vous ne pouvez pas supprimer votre propre compte.",
  "One or more products do not exist":
    "Un ou plusieurs produits n’existent plus.",
  "Order status has changed; reload and retry":
    "Le statut de cette commande a changé. Actualisez la page puis réessayez.",
  "This status transition is not allowed":
    "Ce changement de statut n’est pas autorisé.",
  "Your role cannot perform this transition":
    "Votre rôle ne permet pas ce changement de statut.",
  "Your role cannot perform this action":
    "Votre rôle ne vous permet pas d’effectuer cette action.",
  "You cannot access this order channel":
    "Vous n’avez pas accès à la discussion de cette commande.",
  "Chat channel does not exist": "Cette discussion n’existe plus.",
  "Request validation failed": "Les informations saisies sont invalides.",
  "channelId is required": "La discussion demandée est invalide.",
  "after must be a non-negative integer":
    "Le paramètre de pagination est invalide.",
  "Last-Event-ID must be a non-negative integer":
    "L’identifiant du dernier événement est invalide.",
};

function translateApiMessage(message: string, status: number): string {
  const knownMessage = knownApiMessages[message];
  if (knownMessage) return knownMessage;

  if (/^Product ".+" not found$/.test(message)) {
    return "Ce produit est introuvable ou n’est plus disponible.";
  }
  if (/^Order ".+" not found$/.test(message)) {
    return "Cette commande est introuvable ou n’est plus disponible.";
  }
  if (
    /^Product ".+" is referenced by an order and cannot be deleted$/.test(
      message,
    )
  ) {
    return "Ce produit est associé à une commande et ne peut pas être supprimé.";
  }

  if (status === 401) return "Identifiant ou mot de passe incorrect.";
  if (status === 403) {
    return "Vous n’avez pas les droits nécessaires pour effectuer cette action.";
  }
  if (status === 404) {
    return "La ressource demandée est introuvable ou n’est plus disponible.";
  }
  if (status === 409) {
    return "Cette action est en conflit avec l’état actuel des données.";
  }
  if (status === 400 || status === 422) {
    return "Les informations saisies ne sont pas valides.";
  }
  if (status >= 500) {
    return "Une erreur est survenue sur le serveur. Veuillez réessayer.";
  }
  return "La requête n’a pas pu aboutir. Veuillez réessayer.";
}

export function toFrenchErrorMessage(
  reason: unknown,
  fallback: string,
): string {
  if (reason instanceof ApiError) {
    return translateApiMessage(reason.message, reason.status);
  }
  if (reason instanceof TypeError) {
    return "Impossible de joindre le serveur. Vérifiez votre connexion.";
  }
  return fallback;
}

export function realtimeErrorMessage(errorCode?: string): string {
  const messages: Record<string, string> = {
    INVALID_MESSAGE: "Le message est invalide.",
    RATE_LIMITED:
      "Vous envoyez des messages trop rapidement. Veuillez patienter.",
    FORBIDDEN: "Vous n’avez pas accès à cette discussion.",
    CHANNEL_NOT_FOUND: "Cette discussion n’est plus disponible.",
    CHANNEL_UNAVAILABLE: "La discussion est temporairement indisponible.",
    MESSAGE_NOT_ACCEPTED: "Le message n’a pas pu être envoyé.",
  };
  return messages[errorCode ?? ""] ?? "Le message n’a pas pu être envoyé.";
}
