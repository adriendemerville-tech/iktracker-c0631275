/** Garde SEO : meta_description est du texte brut, sans HTML. */

export const META_DESCRIPTION_MAX = 170;

export function sanitizeMetaDescription(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function prepareMetaDescription(
  value: string | null | undefined,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value == null) return { ok: true, value: null };
  const cleaned = sanitizeMetaDescription(value);
  if (cleaned.length > META_DESCRIPTION_MAX) {
    return {
      ok: false,
      error: `meta_description ne doit pas dépasser ${META_DESCRIPTION_MAX} caractères.`,
    };
  }
  return { ok: true, value: cleaned || null };
}
