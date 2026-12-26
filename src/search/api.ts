import { graphql, type UserError } from '../api.ts';

/** A piece of a hit's title or snippet; `match` for the words that matched. */
export type TextPart = { text: string; match: boolean };

/** A thing found by the search service: its title and snippet in parts, and where it opens. */
export type SearchHit = {
  service: string;
  type: string;
  documentId: string;
  title: string;
  titleParts: TextPart[];
  snippet: TextPart[];
  link: string;
  date: string | null;
  foundBy: ('WORDS' | 'MEANING')[];
  /** The memory about this thing, when the search found that too. */
  memoryLink: string | null;
};

export type HitPage = {
  nodes: SearchHit[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  totalCount: number;
  /** Only the words were looked for: the meaning could not be used just now. */
  meaningSkipped: boolean;
};

export type SearchStatus = {
  documentCount: number;
  services: { service: string; documentCount: number; lastUpdatedAt: string | null }[];
  lastReindex: { reindexId: string; requestedAt: string; services: string[] | null; completed: string[] } | null;
};

const HIT = 'service type documentId title titleParts { text match } snippet { text match } link date foundBy memoryLink';

/** The things matching the words, best first (or newest first), only the services given when some are. */
export async function search(
  token: string,
  query: string,
  services: string[] | null,
  order: 'RELEVANCE' | 'DATE',
  after: string | null,
): Promise<HitPage> {
  const data = await graphql<{ search: HitPage }>(
    token,
    `query Search($query: String!, $services: [String!], $order: SearchOrder, $after: String) {
      search(query: $query, services: $services, order: $order, first: 20, after: $after) {
        nodes { ${HIT} } pageInfo { hasNextPage endCursor } totalCount meaningSkipped
      }
    }`,
    { query, services, order, after },
  );
  return data.search;
}

export async function searchStatus(token: string): Promise<SearchStatus> {
  const data = await graphql<{ searchStatus: SearchStatus }>(
    token,
    `query SearchStatus { searchStatus { documentCount services { service documentCount lastUpdatedAt }
      lastReindex { reindexId requestedAt services completed } } }`,
  );
  return data.searchStatus;
}

/** Asks every service to send its documents again. */
export async function reindexSearch(token: string): Promise<{ userErrors: UserError[] }> {
  const data = await graphql<{ reindexSearch: { userErrors: UserError[] } }>(
    token,
    'mutation ReindexSearch { reindexSearch { reindex { reindexId } userErrors { path code message } } }',
  );
  return data.reindexSearch;
}

/**
 * Where a link into the admin app (personal-hub contract/notifications.md, "Links": a path such as
 * `/activities/<id>`) opens: the contract's short form made into the screen's own address
 * (`/activities?activity=<id>`, `/videos?video=<id>`, `/media?entry=<id>`); any other path as it is
 * (the automations' `/automations?run=<id>`, `/automations?rule=<id>`, `/automations/reminders/<id>` with its `/done` and `/snooze` actions). Anything that is
 * not a path of this app (a full URL, `//host`) opens the start page.
 */
export function adminRoute(link: string): string {
  if (!link.startsWith('/') || link.startsWith('//')) return '/';
  // a page of its own, not an activity
  if (link === '/activities/map') return link;
  const short = /^\/(activities|videos|media)\/([^/?#]+)$/.exec(link);
  if (short === null) return link;
  const [, screen, id] = short;
  const parameter = { activities: 'activity', videos: 'video', media: 'entry' }[screen as 'activities' | 'videos' | 'media'];
  return `/${screen}?${parameter}=${id}`;
}

/** Whether a hit has none of the words searched for: it is there for its meaning. */
export function byMeaningOnly(hit: Pick<SearchHit, 'foundBy'>): boolean {
  return !hit.foundBy.includes('WORDS');
}

/** The names of the things a hit can be, for the screen: the service's own word, readable. */
export function kindOf(hit: Pick<SearchHit, 'service' | 'type'>): string {
  return `${hit.type} · ${hit.service}`;
}
