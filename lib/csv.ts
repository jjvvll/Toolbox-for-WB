// Reading CSV files, however they were saved.

/**
 * The rows of a CSV with commas, semicolons or tabs, without the empty ones. Cells are trimmed; quoted ones can hold
 * commas, quotes ("") and line breaks.
 */
export function parseCsv(text: string): string[][] {
  // An answer copied from a chat can come with its ``` lines.
  const s = text.replace(/^\uFEFF/, "").replace(/^\s*```.*$/gm, "").trim();
  const firstLine = s.split(/\r?\n/, 1)[0];
  const separator = [",", ";", "\t"].reduce((best, c) => (firstLine.split(c).length > firstLine.split(best).length ? c : best), ",");
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') cell += s[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      cell = "";
      quoted = true;
    } else if (c === separator || c === "\n") {
      rows.at(-1)!.push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else cell += c;
  }
  rows.at(-1)!.push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

/** A CSV's text. Excel can save one in the older Windows encoding, which would garble ® and curly quotes. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
