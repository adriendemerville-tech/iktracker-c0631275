import type { ToolContext } from "@lovable.dev/mcp-js";
import { userClient } from "./supabase";

export const unauth = {
  content: [{ type: "text" as const, text: "Non authentifié" }],
  isError: true,
};
export const forbidden = {
  content: [{ type: "text" as const, text: "Accès refusé : rôle admin requis." }],
  isError: true,
};
export const err = (m: string) => ({
  content: [{ type: "text" as const, text: m }],
  isError: true,
});

/** Contrôle explicite du rôle admin (has_role), comme les Edge Functions admin. */
export async function requireAdmin(ctx: ToolContext) {
  if (!ctx.isAuthenticated()) return { ok: false as const, result: unauth };
  const userId = ctx.getUserId();
  if (!userId) return { ok: false as const, result: unauth };
  const client = userClient(ctx);
  const { data, error } = await client.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) return { ok: false as const, result: err(error.message) };
  if (data !== true) return { ok: false as const, result: forbidden };
  return { ok: true as const, client, userId };
}
