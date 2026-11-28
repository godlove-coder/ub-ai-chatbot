// Voyage AI embeddings (Anthropic's recommended embedding provider). 1024 dimensions by default.
const URL = "https://api.voyageai.com/v1/embeddings";

async function call(input: string[], inputType: "document" | "query"): Promise<number[][]> {
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.VOYAGE_API_KEY}` },
    body: JSON.stringify({ input, model: process.env.VOYAGE_MODEL || "voyage-3.5-lite", input_type: inputType }),
  });
  if (!res.ok) throw new Error(`Embedding service error ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

export async function embedDocuments(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 64) out.push(...(await call(texts.slice(i, i + 64), "document")));
  return out;
}

export async function embedQuery(text: string): Promise<number[]> {
  return (await call([text], "query"))[0];
}

/** pgvector accepts the text form "[0.1,0.2,...]". */
export const toVector = (v: number[]) => `[${v.join(",")}]`;
