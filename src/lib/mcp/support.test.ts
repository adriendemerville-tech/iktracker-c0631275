import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  TOKEN_TTL_MS,
  appendAdminReply,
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

describe("jeton de confirmation", () => {
  it("est lié au message et au contenu, et expire après 10 minutes", async () => {
    const now = 1_700_000_000_000;
    const issued = await issueConfirmationToken({
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      closingIndex: 1,
      now,
      secret: SECRET,
    });
    expect(issued.token.split(".")).toHaveLength(3);

    const ok = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
      now: now + 60_000,
      secret: SECRET,
    });
    expect(ok).toEqual({ ok: true, closingIndex: 1 });

    const changed = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse B",
      now: now + 60_000,
      secret: SECRET,
    });
    expect(changed.ok).toBe(false);

    const otherMessage = await verifyConfirmationToken({
      token: issued.token,
      messageId: "22222222-2222-2222-2222-222222222222",
      content: "Réponse A",
      now: now + 60_000,
      secret: SECRET,
    });
    expect(otherMessage.ok).toBe(false);

    const expired = await verifyConfirmationToken({
      token: issued.token,
      messageId: "11111111-1111-1111-1111-111111111111",
      content: "Réponse A",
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
