import type { ViewId } from './addresses.ts';

/** What can be on the map beside what a view is about: the Layers menu switches it. */
export type LayerId = Exclude<ViewId, 'all'> | 'ideas';

export const LAYERS: { id: LayerId; label: string; field: string }[] = [
  { id: 'places', label: 'Places you were', field: 'exploreCountries' },
  { id: 'routes', label: 'Routes', field: 'activityOverview' },
  { id: 'summits', label: 'Summits', field: 'exploreSummits' },
  { id: 'ideas', label: 'Ideas', field: 'spots' },
];

/** What a view shows beside its own things until the owner chooses. */
const AT_FIRST: Record<ViewId, LayerId[]> = { all: ['places', 'routes', 'summits', 'ideas'], places: [], routes: [], summits: ['routes'] };

/** What the owner chose, by `<view>.<layer>`. */
export type Choices = Record<string, boolean>;

/** The layers a view can have beside its own, and whether each is on. */
export const layersOf = (view: ViewId, choices: Choices): { id: LayerId; isOn: boolean }[] =>
  LAYERS.filter(({ id }) => id !== view).map(({ id }) => ({ id, isOn: choices[`${view}.${id}`] ?? AT_FIRST[view].includes(id) }));

export const switched = (choices: Choices, view: ViewId, layer: LayerId, isOn: boolean): Choices => ({ ...choices, [`${view}.${layer}`]: isOn });

const KEY = 'map.layers';

/** The choices kept on this device; what is not readable counts as none. */
export function keptChoices(storage: Pick<Storage, 'getItem'>): Choices {
  try {
    const kept: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    if (typeof kept !== 'object' || kept === null) return {};
    const choices = Object.entries(kept).filter(([, isOn]) => typeof isOn === 'boolean');
    // the ideas were the layer `visit` once: what was chosen since goes before that
    const before = choices.filter(([name]) => name.endsWith('.visit')).map(([name, isOn]) => [name.replace('.visit', '.ideas'), isOn]);
    return Object.fromEntries([...before, ...choices.filter(([name]) => !name.endsWith('.visit'))]);
  } catch {
    return {};
  }
}

export const keepChoices = (storage: Pick<Storage, 'setItem'>, choices: Choices): void => storage.setItem(KEY, JSON.stringify(choices));
