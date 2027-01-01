import { count, when } from '@tkotosz/adventure-kit/words';
import { MAP_PATHS } from '../../mapPage/addresses.ts';
import type { Spot } from '../../spots/api.ts';
import { aboutSpot, spotPath } from '../../spots/spots.ts';
import { SpotSign } from '../../spots/SpotSign.tsx';
import { Rows } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

export const exploreWidgets = [
  defineWidget<{ spots: Pick<Spot, 'id' | 'name' | 'kind' | 'countryName' | 'savedAt'>[] }>({
    id: 'explore.spots',
    service: 'explore',
    title: 'Places to visit',
    description: 'How many are still to visit, and the last ones saved',
    shape: 'list',
    query: 'query SpotsToVisit { spots(been: false) { id name kind countryName savedAt } }',
    draw: ({ spots }, _option, now) => (
      <>
        {spots.length > 0 && <p className="muted empty">{count(spots.length)} still to visit, the last saved:</p>}
        <Rows
          empty="No places to visit"
          rows={spots.slice(0, 3).map((s) => ({ key: s.id, to: spotPath(s.id), lead: <SpotSign kind={s.kind} />, title: s.name, sub: aboutSpot(s), end: when(s.savedAt, now) }))}
        />
      </>
    ),
    link: () => MAP_PATHS.visit,
  }),
];
