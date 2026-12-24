export const zone = 'Europe/Budapest';
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const hour = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' });
export function shift(day: string, count: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

// At 08:00 UTC the local clock is past both possible DST switches in Budapest.
export function cutoff(day: string) {
  const utc = Date.parse(day + 'T08:00:00Z');
  return utc + (8 - Number(hour.format(utc))) * 3600000;
}
/** The day of the edition due at this moment: before 08:00 it is still yesterday's. */
export function editionDay(now: Date) {
  const day = calendar.format(now);
  return now.getTime() < cutoff(day) ? shift(day, -1) : day;
}
export function editionDate(day: string) {
  return new Date(cutoff(day)).toLocaleDateString('en-GB', { timeZone: zone, weekday: 'long', month: 'long', day: 'numeric' });
}

export type Section = 'HUNGARY' | 'WORLD' | 'TECH' | 'INTERESTS' | 'VIDEOS' | 'CINEMA';
export type Choice = 'PASSED' | 'SAVED' | 'READ';
export type Paper = { source: string; title: string; url: string };
export type Story = {
  id: string;
  day: string;
  section: Section;
  title: string;
  summary: string;
  source: string;
  url: string | null;
  publishedAt: string | null;
  papers: Paper[];
  choice: Choice | null;
};
export type SectionCount = { section: Section; found: number; shown: number };
export type Edition = { day: string; stories: Story[]; sections: SectionCount[] };

export const sectionNames: Record<Section, string> = {
  HUNGARY: 'Hungary',
  WORLD: 'World',
  TECH: 'Tech',
  INTERESTS: 'Interests',
  VIDEOS: 'YouTube',
  CINEMA: 'Cinema',
};

/** Where a story opens: a film without a page of its own, in the cinema calendar. */
export const pageOf = (story: Story) => story.url ?? '/sources?releases=HU';

/** The day of the kept edition before or after this one; null when there is none. */
export function neighbor(days: string[], day: string, direction: -1 | 1): string | null {
  const beyond = days.filter((one) => (direction < 0 ? one < day : one > day)).sort();
  return (direction < 0 ? beyond.at(-1) : beyond[0]) ?? null;
}

/** What each section shows of what there was, where something was left out: "Hungary 6 of 227". */
export function leftOut(sections: SectionCount[]): string {
  return sections
    .filter(({ found, shown }) => found > shown)
    .map(({ section, found, shown }) => `${sectionNames[section]} ${shown} of ${found}`)
    .join(' · ');
}

/** The saved stories after a choice: the last saved first, and gone once it is anything else. */
export function savedAfter(saved: Story[], story: Story, choice: Choice | null): Story[] {
  const others = saved.filter(({ id }) => id !== story.id);
  return choice === 'SAVED' ? [{ ...story, choice }, ...others] : others;
}
