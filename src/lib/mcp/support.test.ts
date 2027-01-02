import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  CONFIRMATION_SECRET_MISSING,
  TOKEN_TTL_MS,
  appendAdminReply,
  confirmationSecret,
  escapeIlike,
  issueConfirmationToken,
  normalizeAdminStatus,
  pickClosing,
  signAdminReply,
  verifyConfirmationToken,
} from "./support";

const migrationSql = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../../supabase/migrations/20270101143000_f3a8c1d4-6b27-4e90-9c15-8d4e2a7b1f60.sql",
  ),
  "utf8",
);

const SECRET = "test-mcp-support-secret";
const RECIPIENT = "destinataire@example.com";

describe("signature de réponse admin", () => {
  it("reprend la formule du dashboard : texte, formule, Adrien", () => {
    expect(signAdminReply("Merci pour le détail.", "Bonne journée")).toBe(
      "Merci pour le détail.\n\nBonne journée,\nAdrien.",
    );
  });

  it("ajoute une réponse au fil existant avec le séparateur ---", () => {
    const first = signAdminReply("Premier.", "Amicalement");
    const second = signAdminReply("Suite.", "Bien à toi");
    expect(appendAdminReply(null, first)).toBe(first);
    expect(appendAdminReply(first, second)).toBe(`${first}\n\n---\n\n${second}`);
  });
});

describe("statuts support", () => {
  it("aligne lu / traité / archivé, avec ou sans accent", () => {
    expect(normalizeAdminStatus("lu")).toBe("lu");
    expect(normalizeAdminStatus("traité")).toBe("traite");
    expect(normalizeAdminStatus("traite")).toBe("traite");
    expect(normalizeAdminStatus("archivé")).toBe("archive");
    expect(normalizeAdminStatus("archive")).toBe("archive");
    expect(normalizeAdminStatus("brouillon")).toBeNull();
  });
});

describe("secret de confirmation", () => {
  const keys = [
    "MCP_REPLY_CONFIRMATION_SECRET",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_JWT_SECRET",
  ] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  afterEach(() => {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("n'utilise que MCP_REPLY_CONFIRMATION_SECRET", () => {
    process.env.MCP_REPLY_CONFIRMATION_SECRET = "dedicated-secret";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    process.env.SUPABASE_JWT_SECRET = "jwt-secret";
    expect(confirmationSecret()).toBe("dedicated-secret");
  });

  it("ignore les secrets de repli quand le secret dédié est absent", () => {
    delete process.env.MCP_REPLY_CONFIRMATION_SECRET;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    process.env.SUPABASE_JWT_SECRET = "jwt-secret";
    expect(confirmationSecret()).toBe("");
  });

  it("refuse d'émettre un jeton sans secret dédié", async () => {
    delete process.env.MCP_REPLY_CONFIRMATION_SECRET;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    await expect(
      issueConfirmationToken({
        messageId: "11111111-1111-1111-1111-111111111111",
        content: "Réponse A",
        closingIndex: 1,
        recipientEmail: RECIPIENT,
      }),
    ).rejects.toThrow(CONFIRMATION_SECRET_MISSING);
  });

  it("refuse de vérifier un jeton sans secret dédié", async () => {
    delete process.env.MCP_REPLY_CONFIRMATION_SECRET;
    const verified = await verifyConfirmationToken({
      token: "abc.1.def",
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      recipientEmail: RECIPIENT,
    });
    expect(verified).toEqual({ ok: false, reason: CONFIRMATION_SECRET_MISSING });
  });

  it("le bundle MCP n'utilise plus les secrets de repli", () => {
    const bundle = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "../../../supabase/functions/mcp/index.ts"),
      "utf8",
    );
    expect(bundle).toContain("MCP_REPLY_CONFIRMATION_SECRET");
    expect(bundle).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(bundle).not.toContain("SUPABASE_JWT_SECRET");
    expect(bundle).toMatch(/Secret de confirmation non configur/);
  });
});

describe("jeton de confirmation", () => {
  it("est lié au message et au contenu, et expire après 10 minutes", async () => {
    const now = 1_700_000_000_000;
    const issued = await issueConfirmationToken({
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      closingIndex: 1,
      recipientEmail: RECIPIENT,
      now,
      secret: SECRET,
    });
    expect(issued.token.split(".")).toHaveLength(3);

    const ok = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      recipientEmail: RECIPIENT,
      now: now + 60_000,
      secret: SECRET,
    });
    expect(ok).toEqual({ ok: true, closingIndex: 1 });

    const changed = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse B",
      recipientEmail: RECIPIENT,
      now: now + 60_000,
      secret: SECRET,
    });
    expect(changed.ok).toBe(false);

    const otherMessage = await verifyConfirmationToken({
      token: issued.token,
      messageId: "22222222-2222-2222-2222-222222222222",
      content: "Réponse A",
      recipientEmail: RECIPIENT,
      now: now + 60_000,
      secret: SECRET,
    });
    expect(otherMessage.ok).toBe(false);

    const otherRecipient = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      recipientEmail: "autre@example.com",
      now: now + 60_000,
      secret: SECRET,
    });
    expect(otherRecipient.ok).toBe(false);

    const expired = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      recipientEmail: RECIPIENT,
      now: now + TOKEN_TTL_MS + 1,
      secret: SECRET,
    });
    expect(expired).toEqual({ ok: false, reason: "Jeton de confirmation expiré." });
  });

  it("fige la formule de politesse choisie à l'aperçu", () => {
    expect(pickClosing(2).closing).toBe("Bonne journée");
  });
});

describe("recherche texte", () => {
  it("échappe les jokers ILIKE", () => {
    expect(escapeIlike("100%_ok")).toBe("100\\%\\_ok");
  });
});

describe("migration additive feedback.status", () => {
  it("ajoute la colonne sans DROP TABLE ni DELETE", () => {
    expect(migrationSql).toMatch(/ADD COLUMN IF NOT EXISTS status text/);
    expect(migrationSql).toMatch(/status IN \('lu', 'traite', 'archive'\)/);
    expect(migrationSql).not.toMatch(/DROP TABLE/i);
    expect(migrationSql).not.toMatch(/\bDELETE\b/i);
    expect(migrationSql).not.toMatch(/\bTRUNCATE\b/i);
  });
});
