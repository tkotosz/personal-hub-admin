import { shift } from './edition.ts';

export type Choice = 'pass' | 'save' | 'read';
export type Progress = Record<string, Choice>;
const key = 'daybreak.v1';

// The only persisted data is a week of decisions keyed by opaque Hub item IDs.
function read(): Record<string, Progress> {
  const json = JSON.parse(localStorage.getItem(key) ?? '{}');
  return json && typeof json === 'object' && !Array.isArray(json) ? json : {};
}
export function progress(day: string): Progress {
  try {
    return Object.fromEntries(Object.entries(read()[day] ?? {}).filter(([, value]) => value === 'save' || value === 'pass' || value === 'read'));
  } catch {
    return {};
  }
}
export function store(day: string, latest: string, value: Progress) {
  try {
    const all = read();
    for (const date of Object.keys(all)) if (date < shift(latest, -6) || date > latest) delete all[date];
    all[day] = value;
    localStorage.setItem(key, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
