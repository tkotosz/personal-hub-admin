// The morning editions as sync keeps them: one for any day asked, and what was done with their stories, per session.
import { editionDay, shift, type Choice, type Edition, type Paper, type Section, type Story } from '../src/morning/edition.ts';

type Row = { section: Section; source: string; title: string; summary?: string; url?: string | null; papers?: Paper[] };
const also = (source: string, title: string): Paper => ({ source, title, url: 'https://example.com/also/' + encodeURIComponent(source) });

const rows: Row[] = [
  { section: 'HUNGARY', source: 'City Journal', title: 'A new night train will link Budapest and the Adriatic', summary: 'The seasonal service will leave Keleti after sunset and reach the coast by breakfast, with room for bikes on every train.',
    papers: [also('Morning Post', 'By night train to the sea'), also('The Courier', 'Night train to the Adriatic from June')] },
  { section: 'VIDEOS', source: 'Field Studio', title: 'Along the river', url: 'https://www.youtube.com/watch?v=example0000' },
  { section: 'WORLD', source: 'Science Weekly', title: 'A tiny telescope maps the dark side of the Moon', summary: 'A new instrument is picking up the faint reflections that reveal what lies inside permanently shadowed craters.',
    papers: [also('World Report', 'Moon craters mapped at last')] },
  { section: 'CINEMA', source: '', title: 'River Song', summary: 'Drama', url: 'https://www.imdb.com/title/tt900/' },
  { section: 'TECH', source: 'The Workshop', title: 'A pocket synthesizer you can build in an afternoon', summary: 'The open design pairs a simple sequencer with a handful of knobs and a recycled speaker.' },
  { section: 'HUNGARY', source: 'Morning Post', title: 'The Danube’s old warehouses find a new purpose', summary: 'Studios, a riverside walk and a new market are opening in the former industrial district.' },
  { section: 'VIDEOS', source: 'Trail Journal', title: 'A quick sketch', url: 'https://www.youtube.com/watch?v=example0001' },
  { section: 'INTERESTS', source: 'Science Weekly', title: 'How starlings find their place in a moving flock', summary: 'A three-year field study used high-speed cameras to track how birds make tiny adjustments in flight.' },
  { section: 'CINEMA', source: '', title: 'Early Birds', summary: 'Comedy', url: null },
];
const found: Partial<Record<Section, number>> = { HUNGARY: 227, WORLD: 75, VIDEOS: 9 };

/** What each session did: the choice by story id, the last one last. */
const sessions = new Map<string, Map<string, Choice>>();
const choicesOf = (session: string) => {
  const kept = sessions.get(session) ?? new Map<string, Choice>();
  sessions.set(session, kept);
  return kept;
};

const storyOf = (day: string, i: number, choices: Map<string, Choice>): Story => {
  const { section, source, title, summary = '', url = 'https://example.com/article/' + i, papers = [] } = rows[i];
  const id = `${day}-story-${i}`;
  return { id, day, section, source, title, summary, url, papers, publishedAt: section === 'CINEMA' ? null : `${shift(day, -1)}T${10 + i}:00:00.000Z`, choice: choices.get(id) ?? null };
};
const byId = (id: string, choices: Map<string, Choice>): Story | null => {
  const [, day, place] = /^(\d{4}-\d\d-\d\d)-story-(\d)$/.exec(id) ?? [];
  return day === undefined || rows[Number(place)] === undefined ? null : storyOf(day, Number(place), choices);
};

export function edition(session: string, asked?: string | null): Edition & { madeAt: string } {
  const day = asked ?? editionDay(new Date());
  const stories = rows.map((_, i) => storyOf(day, i, choicesOf(session)));
  return {
    day,
    madeAt: `${day}T07:01:00.000Z`,
    stories,
    sections: [...new Set(rows.map(({ section }) => section))].map((section) => {
      const shown = rows.filter((row) => row.section === section).length;
      return { section, found: found[section] ?? shown, shown };
    }),
  };
}

type Context = { session: string };
export const morningQueries = {
  syncEdition: (_: unknown, { day }: { day?: string | null }, { session }: Context) => edition(session, day),
  syncEditionDays: () => Array.from({ length: 10 }, (_, i) => shift(editionDay(new Date()), -i)),
  syncSavedStories: (_: unknown, _arguments: unknown, { session }: Context) => {
    const choices = choicesOf(session);
    return [...choices].filter(([, choice]) => choice === 'SAVED').reverse().map(([id]) => byId(id, choices));
  },
};
export const morningMutations = {
  chooseSyncStory: (_: unknown, { input }: { input: { id: string; choice?: Choice | null } }, { session }: Context) => {
    const choices = choicesOf(session);
    choices.delete(input.id);
    if (input.choice) choices.set(input.id, input.choice);
    const story = byId(input.id, choices);
    return { story, userErrors: story === null ? [{ path: ['input', 'id'], code: 'NOT_FOUND', message: 'There is no such story.' }] : [] };
  },
};
