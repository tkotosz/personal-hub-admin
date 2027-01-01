import { count, when } from '@tkotosz/adventure-kit/words';
import type { Spot } from '../../ideas/api.ts';
import { aboutSpot, IDEAS, spotPath } from '../../ideas/spots.ts';
import { SpotSign } from '../../ideas/SpotSign.tsx';
import { Rows } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

export const exploreWidgets = [
  defineWidget<{ spots: Pick<Spot, 'id' | 'name' | 'kind' | 'countryName' | 'savedAt'>[] }>({
    id: 'explore.spots',
    service: 'explore',
    title: 'Ideas',
    description: 'How many places and routes are still to visit, and the last ones saved',
    shape: 'list',
    query: 'query SpotsToVisit { spots(been: false) { id name kind countryName savedAt } }',
    draw: ({ spots }, _option, now) => (
      <>
        {spots.length > 0 && <p className="muted empty">{count(spots.length)} still to visit, the last saved:</p>}
        <Rows
          empty="No ideas yet"
          rows={spots.slice(0, 3).map((s) => ({ key: s.id, to: spotPath(s.id), lead: <SpotSign kind={s.kind} />, title: s.name, sub: aboutSpot(s), end: when(s.savedAt, now) }))}
        />
      </>
    ),
    link: () => IDEAS,
  }),
];
