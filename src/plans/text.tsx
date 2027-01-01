/** A piece of a rich text: words, and in bold or a link the pieces within. `href` is null for an address that is not let through. */
type Piece = string | { bold: Piece[] } | { href: string | null; words: Piece[] };

/** `**words**`, or `[words](address)`, in whose address a pair of brackets may be. */
const MARKED = /\*\*([^*]+)\*\*|\[([^[\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

/**
 * The address of a call to a phone number: a whole one, one of the country, or a short one. What stands between its digits is left
 * out, and so is the (0) that is not dialed after a +. Null for anything else, also for two numbers in one: +33 1 99 00 12 34/35.
 */
export function telAddress(phone: string): string | null {
  const bare = phone.replaceAll(' ', '');
  if (/[/-]\d{1,2}$/.test(bare)) return null;
  const number = bare.replace(/^(\+\d+)\(0\)/, '$1').replace(/[()/-]/g, '');
  return /^(\+\d{5,15}|\d{3,15})$/.test(number) ? `tel:${number}` : null;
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
