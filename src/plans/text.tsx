/** A piece of a rich text: words, and in bold or a link the pieces within. `href` is null for an address that is not let through. */
type Piece = string | { bold: Piece[] } | { href: string | null; words: Piece[] };

/** `**words**`, or `[words](address)`, in whose address a pair of brackets may be. */
const MARKED = /\*\*([^*]+)\*\*|\[([^[\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

/** A number as it is written, with the address that calls it. */
export type Callable = { phone: string; address: string };

/** Digits with a space, a hyphen or a slash between them; its area may be in brackets: +33 (0)1 99 00 12 34, 06 30/123-4567. */
const NUMBER = /^(\+?\d{1,4}[ -]?)?(\(\d{1,4}\)[ -]?)?\d+([ /-]\d+)*$/;
/** 01-99-00-12-34. With anything else before them, two digits behind a hyphen are the end of a range: 34-36. */
const PAIRS = /\d{2,3}-\d{2}-\d{2}$/;

/** The digits behind a country: in some it is known how many there are. */
const ABROAD = /^(?:(?:36|385)\d{8,9}|33\d{9}|44\d{9,10}|(?!36|385|33|44)\d{8,13})$/;
/** 112, 1818, 116 117. Another one without a 0 or a country in front lacks its area. */
const SHORT = /^(?:\d{3,4}|116\d{3})$/;

/** The digits to call. Null when it is no number, lacks something, or is perhaps more than one. */
function digitsOf(text: string): string | null {
  // the (0) after a country is not dialed, but in Italy it is
  const bare = text.replace(/^(\+(?!39)\d+[ -]?)\(0\)/, '$1');
  if (!NUMBER.test(bare) || /^(?:\+|00)(?!39)\d+[ -]?\(0/.test(bare)) return null;
  const digits = bare.replace(/[^+\d]/g, '');
  const abroad = /^(?:\+|00)(.*)/.exec(digits)?.[1];
  const length = (abroad ?? digits).length;
  const behind = /[/-](\d+)$/.exec(bare)?.[1].length ?? 0;
  if (behind > 0 && behind < 3 && !(PAIRS.test(bare) && length <= (abroad === undefined ? 11 : 12))) return null;
  // a whole number, and the last digits of another one
  if (behind >= 3 && length - behind >= (abroad === undefined ? 9 : 10)) return null;
  const isWhole = abroad !== undefined ? ABROAD.test(abroad) : digits.startsWith('0') ? length >= 9 && length <= 12 : SHORT.test(digits);
  return isWhole ? digits : null;
}

/** The numbers to call in the text of one: two when both are whole, or short ones of the same length. None when it is not sure where a number ends: +33 1 99 00 12 34/35. */
export function callable(phone: string): Callable[] {
  const text = phone.trim().replace(/\s+/g, ' ');
  const parts = text.split(/ ?[/,;] ?| (?:or|and) /);
  const numbers = parts.map(digitsOf);
  const call = (part: string, digits: string): Callable => ({ phone: part, address: `tel:${digits}` });
  const [first] = numbers;
  if (first !== null) return numbers.every((digits) => digits !== null && (digits.length === first.length || Math.min(digits.length, first.length) > 6)) ? numbers.map((digits, i) => call(parts[i], digits!)) : [];
  // the first part is only an area
  const whole = digitsOf(text.replaceAll(' / ', '/'));
  return whole === null ? [] : [call(text, whole)];
}

/** The address of a call to a number. Null for one that can't be called, and for two. */
export function telAddress(phone: string): string | null {
  const numbers = callable(phone);
  return numbers.length === 1 ? numbers[0].address : null;
}

/** What may be a link: a page of the web or a phone number. */
function letThrough(address: string): string | null {
  if (address.startsWith('tel:')) return telAddress(address.slice(4));
  return /^https?:\/\//i.test(address) && URL.canParse(address) ? address : null;
}

function piecesOf(text: string): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  for (const { 0: found, 1: bold, 2: words, 3: address, index } of text.matchAll(MARKED)) {
    if (index > from) pieces.push(text.slice(from, index));
    pieces.push(bold === undefined ? { href: letThrough(address), words: piecesOf(words) } : { bold: piecesOf(bold) });
    from = index + found.length;
  }
  if (from < text.length) pieces.push(text.slice(from));
  return pieces;
}

const drawn = (pieces: Piece[]) =>
  pieces.map((piece, i) => {
    if (typeof piece === 'string') return piece;
    if ('bold' in piece) return <b key={i}>{drawn(piece.bold)}</b>;
    if (piece.href === null) return <span key={i}>{drawn(piece.words)}</span>;
    // a call stays in its window
    const elsewhere = piece.href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' };
    return (
      <a key={i} href={piece.href} {...elsewhere}>
        {drawn(piece.words)}
      </a>
    );
  });

/** A rich text of a plan: `[words](https://…)` is a link and `**words**` is bold, nothing else. Line breaks are left to the styles. */
export const Rich = ({ text }: { text: string }) => <>{drawn(piecesOf(text))}</>;
