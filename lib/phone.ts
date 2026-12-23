// US phone numbers: reading them however they were typed or pasted, and writing them one way.

export type PhoneParts = { area: string; prefix: string; line: string };

/** 10 digits, or 11 starting with the US country code 1. */
export function parsePhone(input: string): PhoneParts | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  return { area: digits.slice(0, 3), prefix: digits.slice(3, 6), line: digits.slice(6) };
}

const EXTENSION = /(?:\bext(?:ension)?\.?|\bx|#)\s*(\d{1,6})\s*$/i;

/**
 * "Cell: 5125550100 x12" → the label "Cell" and the number "(512) 555-0100 ext. 12"
 * (512.555.0100 with `dots`). Anything that isn't one US number is kept as it was typed.
 */
export function readPhone(text: string, dots = false): { label: string; number: string; ok: boolean } {
  const extension = text.match(EXTENSION)?.[1];
  const main = text.replace(EXTENSION, "");
  const p = parsePhone(main);
  if (!p) return { label: "", number: text.trim(), ok: false };
  const number = dots ? `${p.area}.${p.prefix}.${p.line}` : `(${p.area}) ${p.prefix}-${p.line}`;
  return {
    label: main.replace(/[\d+().:,;/\\\-–—•·\s]+/g, " ").trim(),
    number: extension ? `${number} ext. ${extension}` : number,
    ok: true,
  };
}
