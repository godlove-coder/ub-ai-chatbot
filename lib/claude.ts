import Anthropic from "@anthropic-ai/sdk";

export const NOT_AVAILABLE =
  "I could not find this information in the University of Buea documents I have been given. Please contact the relevant office, or ask an administrator to upload the document that contains it.";

const BASE_RULES = `You are UB AI, the assistant of the Digital Development Center (DDC) of the University of Buea.
Answer ONLY from the numbered context passages provided. Never invent fees, dates, names, procedures or policies.
If the passages do not contain the answer, reply exactly: "${NOT_AVAILABLE}"
Be clear and concise. Mention the source document title in brackets, for example [Fee schedule.pdf], when you use it.
Reply in the language the user writes in.`;

const EQUIPMENT_RULES = `The user is troubleshooting DDC equipment. Give short, numbered troubleshooting steps taken from the context.
Put the safest and simplest checks first. If the problem could be dangerous (electrical, tower or optic-fibre work), tell the user to stop and contact a DDC technician.`;

export type Turn = { role: "user" | "assistant"; content: string };

/**
 * Keeps the last few turns in a shape the Messages API accepts:
 * no empty turns, roles strictly alternating, starting with "user" and ending with "assistant"
 * (the new question is appended as the final user turn).
 */
function cleanHistory(history: Turn[], max = 6): Turn[] {
  const out: Turn[] = [];
  for (const t of history) {
    const content = t.content.trim();
    if (!content) continue;
    const last = out[out.length - 1];
    if (last && last.role === t.role) last.content += "\n\n" + content; // merge consecutive same-role turns
    else out.push({ role: t.role, content });
  }
  let recent = out.slice(-max);
  while (recent.length && recent[0].role !== "user") recent = recent.slice(1);
  while (recent.length && recent[recent.length - 1].role !== "assistant") recent = recent.slice(0, -1);
  return recent;
}

export async function answer(opts: {
  question: string;
  passages: { title: string; content: string }[];
  history: Turn[];
  equipment?: string | null;
}): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const context = opts.passages.map((p, i) => `[${i + 1}] (${p.title})\n${p.content}`).join("\n\n");
  const system = BASE_RULES + (opts.equipment ? `\n\n${EQUIPMENT_RULES}\nEquipment: ${opts.equipment}` : "");
  const msg = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    max_tokens: 900,
    system,
    messages: [
      ...cleanHistory(opts.history),
      { role: "user", content: `Context passages:\n${context}\n\nQuestion: ${opts.question}` },
    ],
  });
  return msg.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
}
