import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CONTACT_PAGE_SOURCE,
  CONTACT_REPLY_EMAIL_MISSING,
  conversationKey,
  isFeedbackVisibleToAccount,
  resolveContactUserId,
  resolveReplyTarget,
} from "./support-contact";

const contactInfo = {
  source: CONTACT_PAGE_SOURCE,
  name: "Camille",
  email: "camille.externe@example.com",
};

describe("rattachement user_id de la page Contact", () => {
  it("n'attache aucun compte si le visiteur n'est pas connecté", () => {
    expect(
      resolveContactUserId({
        sessionUserId: null,
        sessionEmail: null,
        submittedEmail: "camille.externe@example.com",
      }),
    ).toBeNull();
  });

  it("n'attache pas le compte connecté si l'e-mail saisi diffère", () => {
    expect(
      resolveContactUserId({
        sessionUserId: "user-1",
        sessionEmail: "autre.compte@example.com",
        submittedEmail: "camille.externe@example.com",
      }),
    ).toBeNull();
  });

  it("attache le compte seulement si l'e-mail saisi est celui de la session", () => {
    expect(
      resolveContactUserId({
        sessionUserId: "user-1",
        sessionEmail: "Camille.Externe@example.com",
        submittedEmail: "camille.externe@example.com",
      }),
    ).toBe("user-1");
  });
});

describe("destinataire de réponse", () => {
  it("répond à device_info.email pour un message contact_page", () => {
    const target = resolveReplyTarget({
      user_id: "autre-compte",
      device_info: contactInfo,
      accountEmail: "compte.rattache@example.com",
      accountName: "Compte rattaché",
      accountFirstName: "Compte",
    });
    expect(target.reply_to_email).toBe("camille.externe@example.com");
    expect(target.reply_to_name).toBe("Camille");
    expect(target.source).toBe(CONTACT_PAGE_SOURCE);
    expect(target.inAppVisible).toBe(false);
    expect(target.error).toBeNull();
  });

  it("refuse un message contact_page sans e-mail valide", () => {
    const target = resolveReplyTarget({
      user_id: "autre-compte",
      device_info: { source: CONTACT_PAGE_SOURCE, name: "Camille", email: "pas-un-email" },
      accountEmail: "compte.rattache@example.com",
    });
    expect(target.reply_to_email).toBeNull();
    expect(target.error).toBe(CONTACT_REPLY_EMAIL_MISSING);
  });

  it("conserve l'e-mail du compte pour un message in-app", () => {
    const target = resolveReplyTarget({
      user_id: "user-1",
      device_info: { platform: "desktop" },
      accountEmail: "compte@example.com",
      accountName: "Ada Lovelace",
      accountFirstName: "Ada",
    });
    expect(target.reply_to_email).toBe("compte@example.com");
    expect(target.reply_to_name).toBe("Ada Lovelace");
    expect(target.inAppVisible).toBe(true);
    expect(target.source).toBeNull();
  });
});

describe("visibilité in-app", () => {
  it("masque un message contact rattaché à un autre e-mail", () => {
    expect(
      isFeedbackVisibleToAccount({
        device_info: contactInfo,
        accountEmail: "compte.rattache@example.com",
      }),
    ).toBe(false);
  });

  it("affiche un message contact dont l'e-mail est celui du compte", () => {
    expect(
      isFeedbackVisibleToAccount({
        device_info: contactInfo,
        accountEmail: "camille.externe@example.com",
      }),
    ).toBe(true);
  });

  it("isole la conversation admin d'un contact mal rattaché", () => {
    expect(
      conversationKey({
        id: "msg-1",
        user_id: "autre-compte",
        device_info: contactInfo,
        accountEmail: "compte.rattache@example.com",
      }),
    ).toBe("contact:camille.externe@example.com");
  });
});

describe("sources Contact.tsx", () => {
  it("n'utilise plus l'UUID factice et rattache via resolveContactUserId", () => {
    const source = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "../pages/Contact.tsx"),
      "utf8",
    );
    expect(source).toContain("resolveContactUserId");
    expect(source).not.toContain("00000000-0000-0000-0000-000000000000");
  });
});

describe("migration additive feedback.user_id nullable", () => {
  it("rend user_id nullable sans réécrire les lignes existantes", () => {
    const sql = readFileSync(
      resolve(
        dirname(fileURLToPath(import.meta.url)),
        "../../supabase/migrations/20270102080000_a1c4e8b2-7d39-4f15-9a60-2e8b5c1d4f70.sql",
      ),
      "utf8",
    );
    expect(sql).toMatch(/ALTER COLUMN user_id DROP NOT NULL/);
    expect(sql).toMatch(/Anyone can submit contact page feedback/);
    expect(sql).not.toMatch(/DROP TABLE/i);
    expect(sql).not.toMatch(/\bDELETE\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b/i);
    expect(sql).not.toMatch(/\bUPDATE\b/i);
  });
});
