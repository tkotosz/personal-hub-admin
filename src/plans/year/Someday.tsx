import { counted } from '@tkotosz/adventure-kit/words';
import type { Spot } from '../../ideas/api.ts';
import { aboutSpot, IDEAS, spotPath } from '../../ideas/spots.ts';
import { Link } from '../../ui/Link.tsx';

/** The starred ideas, each to make a trip of, and the way to all the others. */
export function Someday({ ideas, onPlan, navigate }: { ideas: Spot[]; onPlan: (idea: Spot) => void; navigate: (to: string) => void }) {
  const left = ideas.filter((idea) => !idea.been);
  const starred = left.filter((idea) => idea.isStarred);
  const others = left.length - starred.length;
  return (
    <section className="year-someday" aria-label="Someday">
      <div className="year-head">
        <h2>Someday</h2>
      </div>
      {starred.length === 0 && <p className="muted">An idea you really dream of stands here once you give it a star.</p>}
      <ul>
        {starred.map((idea) => (
          <li key={idea.id}>
            <Link className="year-idea" to={spotPath(idea.id)} navigate={navigate}>
              <b>{idea.name}</b>
              {idea.note !== null && <span>{idea.note}</span>}
              <small>{aboutSpot(idea)}</small>
            </Link>
            <button className="btn small" aria-label={`Plan it: ${idea.name}`} onClick={() => onPlan(idea)}>
              Plan it
            </button>
          </li>
        ))}
      </ul>
      <Link className="year-more" to={IDEAS} navigate={navigate}>
        {others === 0 ? 'Your ideas' : `${starred.length === 0 ? 'The' : 'The other'} ${counted(others, 'idea', 'ideas')} you saved`}
      </Link>
    </section>
  );
}
