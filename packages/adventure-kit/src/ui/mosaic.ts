/** One photo wide and up to four beside it: which, and how many more the last one stands for. */
export function mosaicOf<P extends { id: string; width: number | null; height: number | null }>(photos: P[], coverId: string | null): { large: P; beside: P[]; more: number } | null {
  if (photos.length === 0) return null;
  const isWide = (p: P) => p.width !== null && p.height !== null && p.width > p.height;
  const large = photos.find((p) => p.id === coverId) ?? photos.find(isWide) ?? photos[0];
  const others = photos.filter((p) => p !== large);
  return { large, beside: others.slice(0, 4), more: Math.max(0, others.length - 4) };
}
