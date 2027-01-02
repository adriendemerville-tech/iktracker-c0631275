/** Identification de l'expéditeur réel des messages support / contact. */

export const CONTACT_PAGE_SOURCE = "contact_page";
export const CONTACT_CONVERSATION_PREFIX = "contact:";
export const CONTACT_REPLY_EMAIL_MISSING =
  "Impossible d'envoyer la réponse : ce message de la page Contact n'a pas d'e-mail destinataire valide dans device_info.email.";
export const CONTACT_CONVERSATION_URL = "https://iktracker.fr/contact";
export const APP_CONVERSATION_URL = "https://iktracker.fr/app/messages";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DeviceInfoLike = {
  source?: unknown;
  name?: unknown;
  email?: unknown;
  [key: string]: unknown;
};

export type ReplyTargetInput = {
  user_id?: string | null;
  device_info?: unknown;
  accountEmail?: string | null;
  accountName?: string | null;
  accountFirstName?: string | null;
};

export type ReplyTarget = {
  source: string | null;
  reply_to_email: string | null;
  reply_to_name: string | null;
  firstName: string;
  inAppVisible: boolean;
  conversationUrl: string;
  error: string | null;
};

export function isValidEmail(value: unknown): value is string {
  return typeof value === "string" && EMAIL_RE.test(value.trim());
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function emailsMatch(a?: string | null, b?: string | null) {
  if (!a || !b) return false;
  return normalizeEmail(a) === normalizeEmail(b);
}

export function parseDeviceInfo(deviceInfo: unknown): DeviceInfoLike | null {
  if (!deviceInfo || typeof deviceInfo !== "object" || Array.isArray(deviceInfo)) return null;
  return deviceInfo as DeviceInfoLike;
}

export function feedbackSource(deviceInfo: unknown): string | null {
  const info = parseDeviceInfo(deviceInfo);
  return typeof info?.source === "string" && info.source.trim() ? info.source.trim() : null;
}

export function isContactPageMessage(deviceInfo: unknown) {
  return feedbackSource(deviceInfo) === CONTACT_PAGE_SOURCE;
}

export function contactEmail(deviceInfo: unknown): string | null {
  const info = parseDeviceInfo(deviceInfo);
  return isValidEmail(info?.email) ? info.email.trim() : null;
}

export function contactName(deviceInfo: unknown): string | null {
  const info = parseDeviceInfo(deviceInfo);
  if (typeof info?.name !== "string") return null;
  const name = info.name.trim();
  return name || null;
}

export function resolveContactUserId(opts: {
  sessionUserId?: string | null;
  sessionEmail?: string | null;
  submittedEmail: string;
}): string | null {
  if (!opts.sessionUserId) return null;
  if (!emailsMatch(opts.sessionEmail, opts.submittedEmail)) return null;
  return opts.sessionUserId;
}

export function isFeedbackVisibleToAccount(opts: {
  device_info?: unknown;
  accountEmail?: string | null;
}) {
  if (!isContactPageMessage(opts.device_info)) return true;
  const email = contactEmail(opts.device_info);
  if (!email) return false;
  return emailsMatch(email, opts.accountEmail);
}

export function conversationKey(opts: {
  id: string;
  user_id?: string | null;
  device_info?: unknown;
  accountEmail?: string | null;
}) {
  if (isContactPageMessage(opts.device_info)) {
    const email = contactEmail(opts.device_info);
    const attachedToSameAccount =
      Boolean(opts.user_id) && Boolean(email) && emailsMatch(email, opts.accountEmail);
    if (!attachedToSameAccount) {
      return `${CONTACT_CONVERSATION_PREFIX}${email ?? opts.id}`;
    }
  }
  return opts.user_id || `orphan:${opts.id}`;
}

export function isContactConversationKey(key: string | null | undefined) {
  return Boolean(key?.startsWith(CONTACT_CONVERSATION_PREFIX));
}

export function resolveReplyTarget(input: ReplyTargetInput): ReplyTarget {
  const source = feedbackSource(input.device_info);
  if (source === CONTACT_PAGE_SOURCE) {
    const email = contactEmail(input.device_info);
    const name = contactName(input.device_info);
    if (!email) {
      return {
        source,
        reply_to_email: null,
        reply_to_name: name,
        firstName: name || "",
        inAppVisible: false,
        conversationUrl: CONTACT_CONVERSATION_URL,
        error: CONTACT_REPLY_EMAIL_MISSING,
      };
    }
    const inAppVisible = Boolean(input.user_id) && emailsMatch(email, input.accountEmail ?? null);
    return {
      source,
      reply_to_email: email,
      reply_to_name: name,
      firstName: name || "",
      inAppVisible,
      conversationUrl: inAppVisible ? APP_CONVERSATION_URL : CONTACT_CONVERSATION_URL,
      error: null,
    };
  }

  const accountEmail = isValidEmail(input.accountEmail) ? input.accountEmail.trim() : null;
  const accountName = input.accountName?.trim() || null;
  return {
    source,
    reply_to_email: accountEmail,
    reply_to_name: accountName,
    firstName: input.accountFirstName?.trim() || "",
    inAppVisible: Boolean(input.user_id),
    conversationUrl: APP_CONVERSATION_URL,
    error: null,
  };
}
