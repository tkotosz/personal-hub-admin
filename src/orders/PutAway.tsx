import { useState, type FormEvent } from 'react';
import type { Order, PutAwayItem } from './api.ts';
import { itemsOf, knownOf, newThing, putAwayLabel, thingsOf, type Thing } from './orders.ts';

/**
 * What stays of an order that arrived: its products, ticked as the mail's reader guessed. Each ticked one becomes a thing
 * in the inventory; what is not ticked (used up, or not to keep track of) is left out.
 */
export function PutAway({ order, categories, busy, onPutAway }: { order: Order; categories: string[]; busy: boolean; onPutAway: (items: PutAwayItem[], restToCome: boolean) => void }) {
  const [things, setThings] = useState(() => thingsOf(order));
  const [restToCome, setRestToCome] = useState(false);
  const change = (key: number, to: Partial<Thing>) => setThings(things.map((t) => (t.key === key ? { ...t, ...to } : t)));
  const save = (e: FormEvent) => {
    e.preventDefault();
    onPutAway(itemsOf(things), restToCome);
  };
  return (
    <form className="form put-away" onSubmit={save}>
      <p className="muted">{things.length === 0 ? 'The mails did not say what is in it. Add what stays.' : 'Tick what stays: it goes into the inventory. The rest is left out.'}</p>
      {things.map((thing) => (
        <ThingFields key={thing.key} thing={thing} onChange={(to) => change(thing.key, to)} />
      ))}
      <datalist id="order-categories">
        {categories.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <button type="button" className="btn" onClick={() => setThings([...things, newThing(things, order)])}>
        Add a thing
      </button>
      <label className="check">
        <input type="checkbox" checked={restToCome} onChange={(e) => setRestToCome(e.target.checked)} />
        More of this order is still to come
      </label>
      <button className="btn primary" disabled={busy}>
        {putAwayLabel(things.filter((t) => t.stays).length, restToCome)}
      </button>
    </form>
  );
}

function ThingFields({ thing, onChange }: { thing: Thing; onChange: (to: Partial<Thing>) => void }) {
  const field = (name: 'name' | 'quantity' | 'category' | 'price' | 'warrantyMonths') => ({ value: thing[name], onChange: (e: { target: { value: string } }) => onChange({ [name]: e.target.value }) });
  // One the owner adds has nothing yet; of the others the line says enough until they want to change it.
  const [isOpen, setIsOpen] = useState(thing.line === null);
  const title = thing.name.trim() === '' ? 'New thing' : thing.name;
  const known = knownOf(thing);
  return (
    <fieldset aria-label={title}>
      <div className="thing">
        <label className="check">
          <input type="checkbox" checked={thing.stays} onChange={(e) => onChange({ stays: e.target.checked })} />
          <span>
            {title}
            {thing.stays && known !== '' && <small>{known}</small>}
          </span>
        </label>
        {thing.stays && !isOpen && (
          <button type="button" className="btn small" aria-label={`Change ${title}`} onClick={() => setIsOpen(true)}>
            Change
          </button>
        )}
      </div>
      {thing.stays && isOpen && (
        <>
          <label>
            Name
            <input required {...field('name')} />
          </label>
          <div className="two">
            <label>
              Category
              <input list="order-categories" placeholder="a new name makes one" {...field('category')} />
            </label>
            <label>
              Quantity
              <input inputMode="numeric" {...field('quantity')} />
            </label>
          </div>
          <div className="two">
            <label>
              Price, {thing.currency}
              <input inputMode="decimal" {...field('price')} />
            </label>
            <label>
              Warranty, months
              <input inputMode="numeric" {...field('warrantyMonths')} />
            </label>
          </div>
        </>
      )}
    </fieldset>
  );
}
