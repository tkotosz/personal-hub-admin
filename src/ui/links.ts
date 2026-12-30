/** Web addresses, from outside or in a text: without React, so unit-tested. */

/** The address when it is one of the web, so that nothing else (`javascript:`) ever becomes a link. */
export const webAddress = (url: string): string | null => (URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) ? url : null);

/** A piece of a text; `href` when it is a web address. */
export type TextPart = { text: string; href: string | null };

/** The text in pieces, its web addresses apart from the rest. Put together again they are the text, line breaks included. */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const { 0: found, index } of text.matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
    const href = webAddress(withoutEnding(found));
    if (href === null) continue;
    if (index > from) parts.push({ text: text.slice(from, index), href: null });
    parts.push({ text: href, href });
    from = index + href.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), href: null });
  return parts;
}

/** The ending of a sentence is not part of an address; a bracket is when it was opened in it, as in `/wiki/Bell_(reef)`. */
function withoutEnding(address: string): string {
  const last = address.at(-1) ?? '';
  const opening = { ')': '(', ']': '[' }[last];
  const isEnding = opening === undefined ? /[.,;:!?'’”»}]/.test(last) : address.split(last).length > address.split(opening).length;
  return isEnding ? withoutEnding(address.slice(0, -1)) : address;
}
