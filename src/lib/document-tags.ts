/** Tags on shared documents: lowercase, trimmed, deduplicated, bounded. */

export const MAX_TAGS = 8;
export const MAX_TAG_LENGTH = 30;

/** Normalise a list or a comma-separated string into clean tags. */
export function normalizeTags(input: unknown): string[] {
  const parts = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];
  const seen = new Set<string>();
  for (const p of parts) {
    if (typeof p !== 'string') continue;
    const tag = p.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH).trim();
    if (tag) seen.add(tag);
    if (seen.size >= MAX_TAGS) break;
  }
  return [...seen];
}

/** Read the stored JSON array back; bad data yields no tags. */
export function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    return normalizeTags(JSON.parse(raw));
  } catch {
    return [];
  }
}
