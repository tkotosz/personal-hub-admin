import { UpDown } from './UpDown.tsx';

/** A number and what it counts. With `down` the number is how far up it went, and that how far down. */
export type Fact = { number: string; text: string; down?: string };

export function Facts({ facts, className }: { facts: Fact[]; className: string }) {
  return (
    <div className={className}>
      {facts.map((f) => (
        <div key={f.text}>
          <b>{f.down === undefined ? f.number : <UpDown up={f.number} down={f.down} stacks />}</b>
          <span>{f.text}</span>
        </div>
      ))}
    </div>
  );
}
