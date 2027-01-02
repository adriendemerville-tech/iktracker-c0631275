/** Helpers des messages support (table public.feedback) pour le MCP admin. */

export const CLOSING_FORMULAS = [
  "Bien à toi",
  "Amicalement",
  "Bonne journée",
  "A bientôt",
] as const;
export const CONVERSATION_URL = "https://iktracker.fr/app/messages";
export const TOKEN_TTL_MS = 10 * 60 * 1000;

export const ADMIN_STATUSES = ["lu", "traite", "archive"] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

export const LIST_STATUSES = [
  "lu",
  "traite",
  "traité",
  "archive",
  "archivé",
  "en_attente",
  "repondu",
] as const;

export type UserIdentity = {
  first_name: string;
  last_name: string;
  email: string;
};

export type FeedbackRow = {
  id: string;
  user_id: string | null;
  message: string;
  image_url: string | null;
  response: string | null;
  responded_at: string | null;
  read_by_user: boolean | null;
  created_at: string;
  phone_number: string | null;
  device_info: unknown;
  is_admin_message: boolean;
  rating: number | null;
  status?: string | null;
};

const FEEDBACK_COLS =
  "id, user_id, message, image_url, response, responded_at, read_by_user, created_at, phone_number, device_info, is_admin_message, rating" as const;

export function feedbackSelect(includeStatus: boolean) {
  return includeStatus ? (`${FEEDBACK_COLS}, status` as const) : FEEDBACK_COLS;
}

export function normalizeAdminStatus(value: string): AdminStatus | null {
  const v = value.trim().toLowerCase();
  if (v === "lu") return "lu";
  if (v === "traite" || v === "traité") return "traite";
  if (v === "archive" || v === "archivé") return "archive";
  return null;
}

export function displayName(identity?: UserIdentity | null) {
  if (!identity) return "";
  return `${identity.first_name || ""} ${identity.last_name || ""}`.trim();
}

export function signAdminReply(response: string, closing: string) {
  return `${response}\n\n${closing},\nAdrien.`;
}

export function appendAdminReply(existingResponse: string | null, signedResponse: string) {
  return existingResponse ? `${existingResponse}\n\n---\n\n${signedResponse}` : signedResponse;
}

export function pickClosing(index?: number) {
  const i =
    index === undefined
      ? Math.floor(Math.random() * CLOSING_FORMULAS.length)
      : ((index % CLOSING_FORMULAS.length) + CLOSING_FORMULAS.length) % CLOSING_FORMULAS.length;
  return { index: i, closing: CLOSING_FORMULAS[i] };
}

export function readEnv(name: string): string | undefined {
  const deno = (globalThis as { Deno?: { env?: { get?: (k: string) => string | undefined } } })
    .Deno;
  const fromDeno = deno?.env?.get?.(name);
  if (fromDeno) return fromDeno;
  if (typeof process !== "undefined") return process.env[name];
  return undefined;
}

export const CONFIRMATION_SECRET_MISSING =
  "Secret de confirmation non configuré. Définir MCP_REPLY_CONFIRMATION_SECRET dans les secrets des Edge Functions.";

export function confirmationSecret() {
  return readEnv("MCP_REPLY_CONFIRMATION_SECRET")?.trim() || "";
}

function bytesToBase64Url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hmacSha256(secret: string, payload: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return bytesToBase64Url(sig);
}

function tokenPayload(
  messageId: string,
  content: string,
  closingIndex: number,
  exp: number,
  recipientEmail: string,
) {
  return `${messageId}|${content}|${closingIndex}|${exp}|${recipientEmail.trim().toLowerCase()}`;
}

export async function issueConfirmationToken(opts: {
  messageId: string;
  content: string;
  closingIndex: number;
  recipientEmail: string;
  now?: number;
  secret?: string;
}) {
  const secret = opts.secret ?? confirmationSecret();
  if (!secret) throw new Error(CONFIRMATION_SECRET_MISSING);
  const exp = (opts.now ?? Date.now()) + TOKEN_TTL_MS;
  const mac = await hmacSha256(
    secret,
    tokenPayload(opts.messageId, opts.content, opts.closingIndex, exp, opts.recipientEmail),
  );
  return {
    token: `${exp.toString(36)}.${opts.closingIndex}.${mac.slice(0, 22)}`,
    expires_at: new Date(exp).toISOString(),
    exp,
  };
}

export async function verifyConfirmationToken(opts: {
  token: string;
  messageId: string;
  content: string;
  recipientEmail: string;
  now?: number;
  secret?: string;
}): Promise<{ ok: true; closingIndex: number } | { ok: false; reason: string }> {
  const secret = opts.secret ?? confirmationSecret();
  if (!secret) return { ok: false, reason: CONFIRMATION_SECRET_MISSING };
  const parts = opts.token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "Jeton de confirmation invalide." };
  const exp = Number.parseInt(parts[0], 36);
  const closingIndex = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(exp) || !Number.isInteger(closingIndex)) {
    return { ok: false, reason: "Jeton de confirmation invalide." };
  }
  if ((opts.now ?? Date.now()) > exp) return { ok: false, reason: "Jeton de confirmation expiré." };
  const expected = await issueConfirmationToken({
    messageId: opts.messageId,
    content: opts.content,
    closingIndex,
    recipientEmail: opts.recipientEmail,
    now: exp - TOKEN_TTL_MS,
    secret,
  });
  if (expected.token !== opts.token) {
    return {
      ok: false,
      reason: "Jeton de confirmation invalide, contenu modifié ou destinataire différent.",
    };
  }
  return { ok: true, closingIndex };
}

export function isMissingStatusColumn(message: string | undefined) {
  if (!message) return false;
  return /status/i.test(message) && /(column|schema cache|does not exist)/i.test(message);
}

export function escapeIlike(term: string) {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function endOfDayIso(date: string) {
  return `${date}T23:59:59.999Z`;
}

export function startOfDayIso(date: string) {
  return `${date}T00:00:00.000Z`;
}
