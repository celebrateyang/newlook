const PAIRS: Record<string, string> = { "}": "{", "]": "[" };

/**
 * Structured output can still leak its own JSON punctuation into a text field, for example `…提升专业感。}],`.
 * Removes that tail only when it holds a closing bracket that nothing in the text opened; other text is unchanged.
 */
export function stripJsonTail(text: string): string {
  const tailStart = text.search(/[\s"'\\,{}[\]]*$/);
  const open: string[] = [];
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "{" || char === "[") open.push(char);
    else if (char in PAIRS) {
      if (open.at(-1) === PAIRS[char]) { open.pop(); continue; }
      if (index < tailStart) continue;
      let clean = text.slice(0, index).replace(/[\s,\\]+$/, "");
      // The quote that closed the JSON string has no partner; a quoted word at the end does.
      if (clean.endsWith('"') && clean.split('"').length % 2 === 0) clean = clean.slice(0, -1).replace(/[\s,\\]+$/, "");
      return clean || text;
    }
  }
  return text;
}

/** Applies stripJsonTail to every string inside parsed model output. */
export function cleanModelText(value: unknown): unknown {
  if (typeof value === "string") return stripJsonTail(value);
  if (Array.isArray(value)) return value.map(cleanModelText);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanModelText(item)]));
  return value;
}
