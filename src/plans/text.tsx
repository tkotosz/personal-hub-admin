/** A piece of a rich text: words, and in bold or a link the pieces within. `href` is null for an address that is not let through. */
type Piece = string | { bold: Piece[] } | { href: string | null; words: Piece[] };

/** `**words**`, or `[words](address)`, in whose address a pair of brackets may be. */
const MARKED = /\*\*([^*]+)\*\*|\[([^[\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

/** A number as it is written, with the address that calls it. */
export type Callable = { phone: string; address: string };

/** One space for all white space in a row, one hyphen for every kind of them, and no marks that are not seen. */
export const plain = (text: string): string => text.replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').replace(/[-\u2010-\u2012\u2212\ufe63\uff0d]+/g, '-');

/** Digits with a space, a hyphen or a slash between them; its area may be in brackets: +33 (0)1 99 00 12 34, 06 30/123-4567. */
const NUMBER = /^(\+?\d{1,4}[ -]?)?(\(\d{1,4}\)[ -]?)?\d+([ /-]\d+)*$/;
/** 01-99-00-12-34. With anything else before them, two digits behind a hyphen are the end of a range: 34-36. */
const PAIRS = /\d{2,3}-\d{2}-\d{2}$/;

/** The codes of countries: those of one and two digits, and all others have three. None begins with a 0. */
export const COUNTRY = '1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|[1-9]\\d\\d';
const ABROAD = new RegExp(`^(?:\\+|00)(${COUNTRY})(\\d+)$`);
/** The 0 that is only dialed within the country: +33 (0)1. Italy has none. */
const INNER_0 = new RegExp(`^(\\+(?!39)(?:${COUNTRY})[ -]?)\\(0\\)[ -]?`);
/** A landline of Italy has its 0 and a mobile number has none: +39 (0)3 may be either. */
const ITALY_0_3 = /^(?:\+|00 ?)39[ -]?\(0\)[ -]?3/;

const each = (countries: string, national: RegExp) => countries.split(' ').map((country): [string, RegExp] => [country, national]);
/** What may stand behind a country, where it is known how long its numbers are (from Google's libphonenumber). */
const NATIONAL = new Map([
  ...each('45 47 356 357 370 371 373 382 386 389', /^[1-9]\d{7}$/),
  ...each('31 33 34 40 41 48 351 375 380 420 421', /^[1-9]\d{8}$/),
  ...each('7 30 90', /^[1-9]\d{9}$/),
  ...each('1', /^[2-9]\d\d[2-9]\d{6}$/),
  ...each('32', /^(?:4[5-9]\d{7}|(?!4[5-9])[1-9]\d{7})$/),
  ...each('36', /^(?:(?:2[01]|3[01]|50|70)\d{7}|(?!2[01]|3[01]|50|70)[1-9]\d{7})$/),
  ...each('39', /^(?:3\d{9}|8\d{8}|0(?!3\d{9}$)\d{7,10})$/),
  ...each('44', /^(?:[2357]\d{9}|[189]\d{8,9})$/),
  ...each('385', /^(?:1\d{7}|[2-9]\d{7,8})$/),
]);

/** 112, 1818, 116 117. Another one without a 0 or a country in front lacks its area. */
const SHORT = /^(?:\d{3,4}|116[ -]?\d{3})$/;
/** One of two short ones. 521/345 is a number without its area. */
const ONE_OF_TWO = /^(?:1\d{2,3}|116\d{3}|911|999)$/;

/** The digits to call. Null when it is no number, lacks something, or is perhaps more than one. */
function digitsOf(text: string): string | null {
  const bare = text.replace(/ ?- ?/g, '-').replace(INNER_0, '$1');
  if (!NUMBER.test(bare) || ITALY_0_3.test(bare)) return null;
  if (SHORT.test(bare) && !bare.startsWith('0')) return bare.replace(/\D/g, '');
  const digits = bare.replace(/[^+\d]/g, '');
  const isAbroad = /^(?:\+|00)/.test(digits);
  const length = digits.replace(/^(?:\+|00)/, '').length;
  const behind = /[/-](\d+)$/.exec(bare)?.[1].length ?? 0;
  if (behind > 0 && behind < 3 && !(PAIRS.test(bare) && length <= (isAbroad ? 12 : 11))) return null;
  // a whole number, and the last digits of another one
  if (behind >= 3 && length - behind >= (isAbroad ? 10 : 9)) return null;
  if (!isAbroad) return digits.startsWith('0') && length >= 9 && length <= 12 ? digits : null;
  const [, country, national] = ABROAD.exec(digits) ?? [];
  if (country === undefined) return null;
  return (NATIONAL.get(country)?.test(national) ?? (!national.startsWith('0') && length >= 8 && length <= 13)) ? digits : null;
}

/** Whether it is known how long the numbers of its country are. Those of Italy's landlines differ. */
export function isOfKnownLength({ address }: Callable): boolean {
  const [, country, national] = ABROAD.exec(address.slice('tel:'.length)) ?? [];
  return country !== undefined && NATIONAL.has(country) && !national.startsWith('0');
}

/** The numbers to call in the text of one: several when all are whole, or two short ones of the same length. None when it is not sure where a number ends: +33 1 99 00 12 34/35. */
export function callable(phone: string): Callable[] {
  const text = plain(phone).trim();
  const parts = text.split(/ ?[/,;] ?| (?:or|and) /);
  const numbers = parts.map(digitsOf);
  const call = (part: string, digits: string): Callable => ({ phone: part, address: `tel:${digits}` });
  const [first] = numbers;
  if (first !== null) {
    const areTwoShort = numbers.length === 2 && numbers.every((digits) => digits !== null && ONE_OF_TWO.test(digits) && digits.length === first.length);
    return numbers.length === 1 || areTwoShort || numbers.every((digits) => digits !== null && digits.length > 6) ? numbers.map((digits, i) => call(parts[i], digits!)) : [];
  }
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
