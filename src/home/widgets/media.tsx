import { dateText, KIND_LABEL, KINDS, ratingText, type MediaKind } from '../../media/api.ts';
import { Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type Entry = { id: string; kind: MediaKind; title: string; rating: { score: number; scale: number; outOfTen: number } | null; finishedOn: string | null; ratedOn: string | null; progress: string | null };
const ENTRY = 'id kind title rating { score scale outOfTen } finishedOn ratedOn progress';

const YEAR_KINDS: MediaKind[] = KINDS.map((k) => k.kind);
/** "movies", "books": the plural for a count. */
const plural = (kind: MediaKind): string => (KINDS.find((k) => k.kind === kind)?.label ?? kind).toLowerCase();

/** One count per kind, aliased by kind: `MOVIE: mediaEntries(kinds: [MOVIE], …) { totalCount }`. */
const yearCounts = YEAR_KINDS.map((kind) => `${kind}: mediaEntries(kinds: [${kind}], statuses: [FINISHED], finishedFrom: $from, first: 1) { totalCount }`).join(' ');

export const mediaWidgets = [
  defineWidget<{ mediaEntries: { nodes: Entry[] } }>({
    id: 'media.progress',
    service: 'media',
    title: 'In progress',
    description: 'What you are watching, reading and playing',
    shape: 'visual',
    query: `query MediaInProgress { mediaEntries(statuses: [IN_PROGRESS], order: ADDED, first: 8) { nodes { ${ENTRY} } } }`,
    draw: ({ mediaEntries }) =>
      mediaEntries.nodes.length === 0 ? (
        <p className="muted empty">Nothing in progress</p>
      ) : (
        <div className="covers">
          {mediaEntries.nodes.map((e) => (
            <div className="cv" key={e.id}>
              <span className={`cover kind-${e.kind}`}>{e.title}</span>
              <span>{e.progress ?? KIND_LABEL[e.kind]}</span>
            </div>
          ))}
        </div>
      ),
    link: () => '/media?status=IN_PROGRESS',
  }),
  defineWidget<{ mediaEntries: { nodes: Entry[] } }>({
    id: 'media.finished',
    service: 'media',
    title: 'Recently finished',
    description: 'The latest you finished, with your rating',
    shape: 'list',
    query: `query MediaFinished { mediaEntries(statuses: [FINISHED], order: FINISHED, first: 4) { nodes { ${ENTRY} } } }`,
    draw: ({ mediaEntries }) => (
      <Rows empty="Nothing finished yet" rows={mediaEntries.nodes.map((e) => ({ key: e.id, to: `/media?entry=${e.id}`, title: e.title, sub: `${KIND_LABEL[e.kind]} · ${dateText(e)}`, end: ratingText(e.rating) }))} />
    ),
    link: () => '/media?status=FINISHED',
  }),
  defineWidget<{ mediaEntries: { nodes: Entry[] } }>({
    id: 'media.top',
    service: 'media',
    title: 'Top rated',
    description: 'Your highest rated, 8 out of 10 and up',
    shape: 'list',
    query: `query MediaTopRated { mediaEntries(order: RATING, minOutOfTen: 8, first: 4) { nodes { ${ENTRY} } } }`,
    draw: ({ mediaEntries }) => (
      <Rows
        empty="Nothing rated 8 or more"
        rows={mediaEntries.nodes.map((e) => ({ key: e.id, to: `/media?entry=${e.id}`, title: e.title, sub: `${KIND_LABEL[e.kind]}${e.finishedOn === null ? '' : ` · ${e.finishedOn}`}`, end: ratingText(e.rating) }))}
      />
    ),
    link: () => '/media?order=RATING',
  }),
  defineWidget<Record<MediaKind, { totalCount: number }>>({
    id: 'media.year',
    service: 'media',
    title: 'This year',
    description: 'How many you finished this year, by kind',
    shape: 'tile',
    query: `query MediaThisYear($from: String) { ${yearCounts} }`,
    variables: (_option, now) => ({ from: `${now.getFullYear()}-01-01` }),
    draw: (counts) => {
      const kinds = YEAR_KINDS.filter((kind) => counts[kind].totalCount > 0).sort((a, b) => counts[b].totalCount - counts[a].totalCount);
      const total = YEAR_KINDS.reduce((sum, kind) => sum + counts[kind].totalCount, 0);
      return <Tile big={total} sub={kinds.length === 0 ? 'nothing finished yet' : kinds.slice(0, 3).map((kind) => `${counts[kind].totalCount} ${plural(kind)}`).join(' · ')} />;
    },
    link: () => '/media?status=FINISHED',
  }),
];
