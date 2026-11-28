/** Extracts plain text from an uploaded PDF, Word (.docx) or text file. */
export async function extractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".pdf")) {
    const pdf = (await import("pdf-parse/lib/pdf-parse.js")).default;
    return (await pdf(buf)).text;
  }
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ buffer: buf })).value;
  }
  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".csv")) return buf.toString("utf8");
  throw new Error("Unsupported file type. Upload a PDF, DOCX, TXT or MD file.");
}
