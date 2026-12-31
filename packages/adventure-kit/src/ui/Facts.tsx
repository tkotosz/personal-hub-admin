/** A number and what it counts. */
export type Fact = { number: string; text: string };

export function Facts({ facts, className }: { facts: Fact[]; className: string }) {
  return (
    <div className={className}>
      {facts.map((f) => (
        <div key={f.text}>
          <b>{f.number}</b>
          <span>{f.text}</span>
        </div>
      ))}
    </div>
  );
}
