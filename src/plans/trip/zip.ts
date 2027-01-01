/** A ZIP of files as they are, not compressed: GPX files are small, and every computer opens it. */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Numbers one after the other, each in two or four bytes, the lowest first. */
function packed(...fields: [size: 2 | 4, value: number][]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

/** 1 January 1980, the first day a ZIP knows: the files say nothing of when they were made. */
const NO_DATE: [2, number][] = [[2, 0], [2, 0x21]];
/** The names are UTF-8. */
const UTF8 = 0x0800;

export type ZipEntry = { name: string; bytes: Uint8Array<ArrayBuffer> };

export function zipOf(entries: ZipEntry[]): Blob {
  const files: Uint8Array<ArrayBuffer>[] = [];
  const list: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const { name, bytes } of entries) {
    const title = new TextEncoder().encode(name);
    const about: [2 | 4, number][] = [[2, 20], [2, UTF8], [2, 0], ...NO_DATE, [4, crc32(bytes)], [4, bytes.length], [4, bytes.length], [2, title.length], [2, 0]];
    const head = packed([4, 0x04034b50], ...about);
    files.push(head, title, bytes);
    list.push(packed([4, 0x02014b50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), title);
    at += head.length + title.length + bytes.length;
  }
  const listed = list.reduce((sum, part) => sum + part.length, 0);
  return new Blob([...files, ...list, packed([4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, listed], [4, at], [2, 0])], { type: 'application/zip' });
}
