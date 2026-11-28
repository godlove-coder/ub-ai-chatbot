/** Splits text into overlapping chunks (about 900 characters) on paragraph/sentence boundaries. */
export function chunkText(raw: string, size = 900, overlap = 150): string[] {
  const text = raw.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return [];
  const pieces = text
    .split(/\n\n+/)
    .flatMap((p) => (p.length <= size ? [p] : p.match(/[^.!?\n]+[.!?]?\s*/g) ?? [p]))
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let cur = "";
  for (const p of pieces) {
    if (cur && cur.length + p.length + 1 > size) {
      chunks.push(cur);
      cur = cur.slice(Math.max(0, cur.length - overlap)).replace(/^\S*\s/, "") + " " + p;
    } else {
      cur = cur ? cur + "\n" + p : p;
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks.flatMap((c) => (c.length > size * 2 ? c.match(new RegExp(`[\\s\\S]{1,${size}}`, "g")) ?? [c] : [c]));
}
