import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { err, requireAdmin } from "../admin";
import {
  contactEmail,
  emailsMatch,
  isContactPageMessage,
  resolveReplyTarget,
  type ReplyTarget,
} from "../../support-contact";
import {
  CONFIRMATION_SECRET_MISSING,
  LIST_STATUSES,
  appendAdminReply,
  confirmationSecret,
  displayName,
  endOfDayIso,
  escapeIlike,
  feedbackSelect,
  isMissingStatusColumn,
  issueConfirmationToken,
  normalizeAdminStatus,
  pickClosing,
  signAdminReply,
  startOfDayIso,
  verifyConfirmationToken,
  type FeedbackRow,
  type UserIdentity,
} from "../support";

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const STATUS_MIGRATION_HINT =
  "La colonne feedback.status est absente. Appliquer à la main la migration additive 20270101143000_feedback_admin_status.sql.";

type AdminClient =
  Awaited<ReturnType<typeof requireAdmin>> extends infer R
    ? R extends { ok: true; client: infer C }
      ? C
      : never
    : never;

async function loadIdentity(
  client: AdminClient,
  userId: string | null | undefined,
): Promise<UserIdentity | null> {
  if (!userId) return null;
  const { data } = await client.rpc("search_users", {
    search_term: userId,
    limit_count: 1,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return {
    first_name: row.first_name || "",
    last_name: row.last_name || "",
    email: row.email || "",
  };
}

async function loadIdentities(client: AdminClient, userIds: Array<string | null | undefined>) {
  const map = new Map<string, UserIdentity>();
  for (const userId of userIds) {
    if (!userId) continue;
    const identity = await loadIdentity(client, userId);
    if (identity) map.set(userId, identity);
  }
  return map;
}

function replyTargetFor(row: FeedbackRow, identity?: UserIdentity | null): ReplyTarget {
  return resolveReplyTarget({
    user_id: row.user_id,
    device_info: row.device_info,
    accountEmail: identity?.email ?? "",
    accountName: displayName(identity),
    accountFirstName: identity?.first_name ?? "",
  });
}

function withIdentity(row: FeedbackRow, identity?: UserIdentity | null) {
  const target = replyTargetFor(row, identity);
  return {
    ...row,
    user_first_name: identity?.first_name ?? "",
    user_last_name: identity?.last_name ?? "",
    user_email: identity?.email ?? "",
    user_name: displayName(identity),
    source: target.source,
    reply_to_email: target.reply_to_email,
    reply_to_name: target.reply_to_name,
  };
}

function isIsolatedContactThread(row: FeedbackRow, identity?: UserIdentity | null) {
  const target = replyTargetFor(row, identity);
  return isContactPageMessage(row.device_info) && !target.inAppVisible;
}

async function fetchFeedbackById(client: AdminClient, id: string) {
  const withStatus = await client
    .from("feedback")
    .select(feedbackSelect(true))
    .eq("id", id)
    .maybeSingle();
  if (!withStatus.error) return { row: withStatus.data as FeedbackRow | null, hasStatus: true };
  if (!isMissingStatusColumn(withStatus.error.message)) {
    return { error: withStatus.error.message, row: null, hasStatus: false };
  }
  const fallback = await client
    .from("feedback")
    .select(feedbackSelect(false))
    .eq("id", id)
    .maybeSingle();
  if (fallback.error) return { error: fallback.error.message, row: null, hasStatus: false };
  return { row: fallback.data as FeedbackRow | null, hasStatus: false };
}

export const listSupportMessagesTool = defineTool({
  name: "list_support_messages",
  title: "Lister les messages support",
  description:
    "Liste les messages utilisateurs de public.feedback (dashboard admin). Chaque message expose source, reply_to_email et reply_to_name (expéditeur réel pour la page Contact). Filtres : statut, plage de dates, utilisateur, recherche texte. Limite par défaut 50, max 200. Réservé aux admins.",
  inputSchema: {
    status: z
      .enum(LIST_STATUSES)
      .optional()
      .describe(
        "lu, traité, archivé (colonne status) ; en_attente = sans réponse ; repondu = déjà répondu.",
      ),
    from: DATE.optional().describe("Date de début incluse (YYYY-MM-DD)."),
    to: DATE.optional().describe("Date de fin incluse (YYYY-MM-DD)."),
    user_id: z.string().uuid().optional().describe("Filtrer sur l'UUID de l'utilisateur."),
    user: z
      .string()
      .max(200)
      .optional()
      .describe("Recherche utilisateur (e-mail, nom ou UUID) via search_users."),
    search: z
      .string()
      .max(200)
      .optional()
      .describe("Recherche texte dans le message et la réponse."),
    limit: z.number().int().min(1).max(200).optional().describe("Défaut 50, max 200."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ status, from, to, user_id, user, search, limit }, ctx) => {
    const gate = await requireAdmin(ctx);
    if (!gate.ok) return gate.result;
    try {
      const client = gate.client;
      let userIds: string[] | undefined;
      if (user_id) userIds = [user_id];
      if (user) {
        const { data, error } = await client.rpc("search_users", {
          search_term: user,
          limit_count: 100,
        });
        if (error) return err(error.message);
        const found = (data ?? []).map((u: { user_id: string }) => u.user_id);
        const matchedIds = userIds ? userIds.filter((id) => found.includes(id)) : found;
        userIds = matchedIds;
        if (matchedIds.length === 0) {
          return {
            content: [{ type: "text", text: JSON.stringify([], null, 2) }],
            structuredContent: { messages: [], count: 0 },
          };
        }
      }

      const runQuery = async (includeStatus: boolean) => {
        let q = client
          .from("feedback")
          .select(feedbackSelect(includeStatus))
          .order("created_at", { ascending: false })
          .limit(limit ?? 50);
        if (from) q = q.gte("created_at", startOfDayIso(from));
        if (to) q = q.lte("created_at", endOfDayIso(to));
        if (userIds) q = q.in("user_id", userIds);
        if (search) {
          const term = escapeIlike(search);
          q = q.or(`message.ilike.%${term}%,response.ilike.%${term}%`);
        }
        if (status === "en_attente") q = q.is("response", null).eq("is_admin_message", false);
        if (status === "repondu") q = q.not("response", "is", null);
        const adminStatus = status ? normalizeAdminStatus(status) : null;
        if (adminStatus) {
          if (!includeStatus) return { error: STATUS_MIGRATION_HINT, data: null };
          q = q.eq("status", adminStatus);
        }
        return q;
      };

      let result = await runQuery(true);
      if (
        result.error &&
        typeof result.error === "string" &&
        result.error === STATUS_MIGRATION_HINT
      ) {
        return err(STATUS_MIGRATION_HINT);
      }
      if (
        result.error &&
        typeof result.error !== "string" &&
        isMissingStatusColumn(result.error.message)
      ) {
        if (status && normalizeAdminStatus(status)) return err(STATUS_MIGRATION_HINT);
        result = await runQuery(false);
      }
      if (result.error) {
        const message = typeof result.error === "string" ? result.error : result.error.message;
        return err(message);
      }
      const rows = (result.data ?? []) as unknown as FeedbackRow[];
      const identities = await loadIdentities(client, [
        ...new Set(rows.map((r) => r.user_id).filter((id): id is string => Boolean(id))),
      ]);
      const messages = rows.map((row) =>
        withIdentity(row, row.user_id ? identities.get(row.user_id) : null),
      );
      return {
        content: [{ type: "text", text: JSON.stringify(messages, null, 2) }],
        structuredContent: { messages, count: messages.length },
      };
    } catch (e) {
      return err((e as Error).message);
    }
  },
});

export const getSupportThreadTool = defineTool({
  name: "get_support_thread",
  title: "Lire un fil support",
  description:
    "Retourne le fil de la conversation, l'identité du compte rattaché, source, reply_to_email / reply_to_name (destinataire réel) et les réponses déjà envoyées. Un message Contact dont l'e-mail diffère du compte rattaché n'est pas mélangé au fil de ce compte. Réservé aux admins.",
  inputSchema: {
    message_id: z.string().uuid().describe("Identifiant d'un message du fil (UUID)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ message_id }, ctx) => {
    const gate = await requireAdmin(ctx);
    if (!gate.ok) return gate.result;
    try {
      const client = gate.client;
      const found = await fetchFeedbackById(client, message_id);
      if (found.error) return err(found.error);
      if (!found.row) return err("Message introuvable");

      const identity = await loadIdentity(client, found.row.user_id);
      const isolatedContact = isIsolatedContactThread(found.row, identity);
      const isolatedEmail = isolatedContact ? contactEmail(found.row.device_info) : null;

      const loadThread = async (includeStatus: boolean) => {
        let q = client
          .from("feedback")
          .select(feedbackSelect(includeStatus))
          .order("created_at", { ascending: true });
        if (found.row!.user_id) q = q.eq("user_id", found.row!.user_id);
        else q = q.eq("id", found.row!.id);
        return q;
      };

      let thread = await loadThread(found.hasStatus);
      if (thread.error && isMissingStatusColumn(thread.error.message))
        thread = await loadThread(false);
      if (thread.error) return err(thread.error.message);

      let threadRows = (thread.data ?? []) as unknown as FeedbackRow[];
      if (isolatedContact) {
        threadRows = threadRows.filter((row) => {
          if (!isContactPageMessage(row.device_info)) return false;
          if (isolatedEmail) return emailsMatch(contactEmail(row.device_info), isolatedEmail);
          return row.id === found.row!.id;
        });
        if (threadRows.length === 0) threadRows = [found.row];
      } else if (found.row.user_id) {
        threadRows = threadRows.filter((row) => !isIsolatedContactThread(row, identity));
      }

      const target = replyTargetFor(found.row, identity);
      const messages = threadRows.map((row) => withIdentity(row, identity));
      const payload = {
        user: {
          user_id: found.row.user_id,
          first_name: identity?.first_name ?? "",
          last_name: identity?.last_name ?? "",
          name: displayName(identity),
          email: identity?.email ?? "",
        },
        source: target.source,
        reply_to_email: target.reply_to_email,
        reply_to_name: target.reply_to_name,
        message_id,
        messages,
        replies: messages
          .filter((m) => m.response)
          .map((m) => ({
            message_id: m.id,
            response: m.response,
            responded_at: m.responded_at,
            read_by_user: m.read_by_user,
          })),
      };
      return {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      };
    } catch (e) {
      return err((e as Error).message);
    }
  },
});

export const replySupportMessageTool = defineTool({
  name: "reply_support_message",
  title: "Répondre à un message support",
  description:
    "Répond à un message comme le dashboard admin : signature Adrien, enregistrement dans feedback.response, e-mail admin-reply. Pour un message de la page Contact, le destinataire est device_info.email (reply_to_email), pas l'e-mail du compte user_id. Par défaut dryRun=true (aperçu + confirmation_token ~10 min, lié au destinataire). L'envoi réel exige dryRun=false, le jeton et le secret MCP_REPLY_CONFIRMATION_SECRET. Réservé aux admins.",
  inputSchema: {
    message_id: z.string().uuid().describe("Message auquel répondre (UUID)."),
    response: z.string().min(1).max(4000).describe("Texte de la réponse, avant signature."),
    dryRun: z
      .boolean()
      .optional()
      .describe("Aperçu par défaut (true). false pour envoyer avec le jeton."),
    confirmation_token: z
      .string()
      .optional()
      .describe("Jeton renvoyé par l'aperçu, obligatoire si dryRun=false."),
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  },
  handler: async ({ message_id, response, dryRun, confirmation_token }, ctx) => {
    const gate = await requireAdmin(ctx);
    if (!gate.ok) return gate.result;
    const preview = dryRun !== false;
    try {
      const client = gate.client;
      const found = await fetchFeedbackById(client, message_id);
      if (found.error) return err(found.error);
      if (!found.row) return err("Message introuvable");
      if (found.row.is_admin_message) {
        return err("Ce message est déjà un message admin. Répondre au message utilisateur du fil.");
      }

      const identity = await loadIdentity(client, found.row.user_id);
      const target = replyTargetFor(found.row, identity);
      if (target.error) return err(target.error);
      const content = response.trim();
      const recipientEmail = target.reply_to_email;
      const tokenRecipient = recipientEmail ?? "";

      if (preview) {
        const { index, closing } = pickClosing();
        const signed = signAdminReply(content, closing);
        const fullResponse = appendAdminReply(found.row.response, signed);
        const secretReady = Boolean(confirmationSecret());
        const issued = secretReady
          ? await issueConfirmationToken({
              messageId: message_id,
              content,
              closingIndex: index,
              recipientEmail: tokenRecipient,
            })
          : null;
        const email = recipientEmail
          ? {
              templateName: "admin-reply",
              recipientEmail,
              recipientName: target.reply_to_name,
              templateData: {
                firstName: target.firstName,
                excerpt: content.slice(0, 400),
                conversationUrl: target.conversationUrl,
              },
            }
          : null;
        const payload = {
          dryRun: true,
          message_id,
          source: target.source,
          reply_to_email: target.reply_to_email,
          reply_to_name: target.reply_to_name,
          user: {
            user_id: found.row.user_id,
            name: displayName(identity),
            email: identity?.email ?? "",
          },
          current_response: found.row.response,
          signed_response: signed,
          stored_response: fullResponse,
          update: {
            response: fullResponse,
            responded_at: "horodatage à l'envoi",
            read_by_user: false,
          },
          email,
          email_skipped_reason: recipientEmail
            ? null
            : "Aucun e-mail destinataire trouvé pour ce message.",
          in_app: target.inAppVisible
            ? {
                conversation: target.conversationUrl,
                banner: "AdminReplyBanner si read_by_user=false",
              }
            : {
                conversation: null,
                banner: null,
                reason: "Réponse e-mail uniquement : le compte rattaché n'est pas le destinataire.",
              },
          confirmation_token: issued?.token ?? null,
          expires_at: issued?.expires_at ?? null,
          confirmation_unavailable_reason: secretReady ? null : CONFIRMATION_SECRET_MISSING,
        };
        return {
          content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
        };
      }

      if (!confirmationSecret()) return err(CONFIRMATION_SECRET_MISSING);
      if (!confirmation_token) return err("confirmation_token requis lorsque dryRun=false.");
      const verified = await verifyConfirmationToken({
        token: confirmation_token,
        messageId: message_id,
        content,
        recipientEmail: tokenRecipient,
      });
      if (!verified.ok) return err(verified.reason);

      const { closing } = pickClosing(verified.closingIndex);
      const signed = signAdminReply(content, closing);
      const fullResponse = appendAdminReply(found.row.response, signed);
      const respondedAt = new Date().toISOString();
      const { data: updated, error: uErr } = await client
        .from("feedback")
        .update({
          response: fullResponse,
          responded_at: respondedAt,
          read_by_user: false,
        })
        .eq("id", message_id)
        .select(feedbackSelect(found.hasStatus))
        .maybeSingle();
      if (uErr) return err(uErr.message);
      if (!updated) return err("Message introuvable ou droits insuffisants (admin requis)");

      let emailResult: { sent: boolean; error?: string } = { sent: false };
      if (recipientEmail) {
        try {
          const { error: mailErr } = await client.functions.invoke("send-transactional-email", {
            body: {
              templateName: "admin-reply",
              recipientEmail,
              idempotencyKey: `admin-reply-${message_id}-${Date.now()}`,
              templateData: {
                firstName: target.firstName,
                excerpt: content.slice(0, 400),
                conversationUrl: target.conversationUrl,
              },
            },
          });
          emailResult = mailErr ? { sent: false, error: mailErr.message } : { sent: true };
        } catch (e) {
          emailResult = { sent: false, error: (e as Error).message };
        }
      } else {
        emailResult = { sent: false, error: "Aucun e-mail destinataire trouvé pour ce message." };
      }

      const payload = {
        dryRun: false,
        message: withIdentity(updated as unknown as FeedbackRow, identity),
        stored_response: fullResponse,
        source: target.source,
        reply_to_email: target.reply_to_email,
        reply_to_name: target.reply_to_name,
        email: emailResult,
        in_app: target.inAppVisible
          ? {
              conversation: target.conversationUrl,
              banner: "AdminReplyBanner si read_by_user=false",
            }
          : {
              conversation: null,
              banner: null,
              reason: "Réponse e-mail uniquement : le compte rattaché n'est pas le destinataire.",
            },
      };
      return {
        content: [{ type: "text", text: `Réponse enregistrée pour ${message_id}.` }],
        structuredContent: payload,
      };
    } catch (e) {
      return err((e as Error).message);
    }
  },
});

export const markMessageStatusTool = defineTool({
  name: "mark_message_status",
  title: "Marquer le statut d'un message",
  description:
    "Marque un message support comme lu, traité ou archivé (colonne feedback.status). Réservé aux admins. Nécessite la migration additive si la colonne n'existe pas encore.",
  inputSchema: {
    message_id: z.string().uuid().describe("Identifiant du message (UUID)."),
    status: z
      .enum(["lu", "traité", "traite", "archivé", "archive"])
      .describe("lu, traité ou archivé."),
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  handler: async ({ message_id, status }, ctx) => {
    const gate = await requireAdmin(ctx);
    if (!gate.ok) return gate.result;
    try {
      const normalized = normalizeAdminStatus(status);
      if (!normalized) return err("Statut invalide. Valeurs : lu, traité, archivé.");
      const { data, error } = await gate.client
        .from("feedback")
        .update({ status: normalized })
        .eq("id", message_id)
        .select(feedbackSelect(true))
        .maybeSingle();
      if (error) {
        if (isMissingStatusColumn(error.message)) return err(STATUS_MIGRATION_HINT);
        return err(error.message);
      }
      if (!data) return err("Message introuvable ou droits insuffisants (admin requis)");
      return {
        content: [{ type: "text", text: `Message ${message_id} marqué ${normalized}.` }],
        structuredContent: { message: data },
      };
    } catch (e) {
      return err((e as Error).message);
    }
  },
});
