import { townPath, type EnteredTown } from './api.ts';

/** The towns an opened activity went through, in order, the new ones marked; nothing when there are none. */
export function TownsEntered({ entered, navigate }: { entered: EnteredTown[]; navigate: (to: string) => void }) {
  if (entered.length === 0) return null;
  const fresh = entered.filter((e) => e.isFirst).length;
  return (
    <section className="card" aria-label="Towns">
      <h3 style={{ marginTop: 0 }}>
        {entered.length === 1 ? '1 town' : `${entered.length} towns`}
        {fresh > 0 && `, ${fresh} new`}
      </h3>
      <div className="pills">
        {entered.map(({ town, isFirst }) => (
          <a
            key={town.id}
            className={`pill ${isFirst ? 'ok' : 'plain'}`}
            href={townPath(town.id)}
            onClick={(e) => {
              e.preventDefault();
              navigate(townPath(town.id));
            }}
          >
            {town.name}
            {isFirst && ' · new'}
          </a>
        ))}
      </div>
    </section>
  );
}
