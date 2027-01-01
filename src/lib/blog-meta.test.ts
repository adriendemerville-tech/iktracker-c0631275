import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { META_DESCRIPTION_MAX, prepareMetaDescription, sanitizeMetaDescription } from "./blog-meta";

const blogTools = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "./mcp/tools/blog.ts"),
  "utf8",
);

describe("sanitizeMetaDescription", () => {
  it("retire les balises HTML et normalise les espaces", () => {
    expect(sanitizeMetaDescription("  Calculez  <b>vos IK</b>   2026. ")).toBe(
      "Calculez vos IK 2026.",
    );
  });

  it("retire un fragment HTML collé dans la meta", () => {
    expect(sanitizeMetaDescription('<p>Barème <a href="/blog">officiel</a></p>')).toBe(
      "Barème officiel",
    );
  });

  it("laisse un texte déjà propre inchangé", () => {
    expect(sanitizeMetaDescription("Indemnités kilométriques 2026")).toBe(
      "Indemnités kilométriques 2026",
    );
  });
});

describe("prepareMetaDescription", () => {
  it("conserve la limite de 170 caractères après nettoyage", () => {
    const tooLong = "a".repeat(META_DESCRIPTION_MAX + 1);
    expect(prepareMetaDescription(tooLong)).toEqual({
      ok: false,
      error: "meta_description ne doit pas dépasser 170 caractères.",
    });
  });

  it("accepte 170 caractères après retrait du HTML", () => {
    const html = `<em>${"b".repeat(META_DESCRIPTION_MAX)}</em>`;
    expect(prepareMetaDescription(html)).toEqual({
      ok: true,
      value: "b".repeat(META_DESCRIPTION_MAX),
    });
  });

  it("renvoie null pour une valeur vide ou uniquement HTML", () => {
    expect(prepareMetaDescription("")).toEqual({ ok: true, value: null });
    expect(prepareMetaDescription("<br/>")).toEqual({ ok: true, value: null });
    expect(prepareMetaDescription(null)).toEqual({ ok: true, value: null });
  });
});

describe("outils MCP blog", () => {
  it("nettoie meta_description à la création et à la mise à jour", () => {
    expect(blogTools).toContain("prepareMetaDescription");
    expect(blogTools).toMatch(/createBlogPostTool[\s\S]*prepareMetaDescription/);
    expect(blogTools).toMatch(/updateBlogPostTool[\s\S]*prepareMetaDescription/);
    expect(blogTools).toContain(".max(170)");
  });
});
