import { code128, drawingSVG, ean13, qrcode } from 'bwip-js/browser';

const FORMATS: Record<string, { draw: typeof code128; bcid: string }> = {
  code128: { draw: code128, bcid: 'code128' },
  ean13: { draw: ean13, bcid: 'ean13' },
  qr: { draw: qrcode, bcid: 'qrcode' },
};

/** The barcode as an SVG picture; null when it cannot be drawn (an unknown format, a wrong check digit). */
export function barcodeSvg(text: string, format: string): string | null {
  const known = FORMATS[format];
  if (known === undefined) return null;
  try {
    // black on the white it is shown on, without the number: the page writes that under it
    return known.draw({ bcid: known.bcid, text, includetext: false, ...(format === 'qr' ? {} : { height: 14 }) }, drawingSVG());
  } catch {
    return null;
  }
}

/** The barcode on white with its number under it: for a scanner, and for typing in when that fails. */
export function Barcode({ text, format }: { text: string; format: string }) {
  const svg = barcodeSvg(text, format);
  return (
    <div className={`barcode ${format === 'qr' ? 'square' : ''}`}>
      {svg === null ? (
        <p>This barcode can&apos;t be drawn: type in its number.</p>
      ) : (
        // drawn by the library from the text alone: the SVG holds paths, never the text itself
        <div role="img" aria-label={`Barcode ${text}`} dangerouslySetInnerHTML={{ __html: svg }} />
      )}
      <b>{text}</b>
    </div>
  );
}
