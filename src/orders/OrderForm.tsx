import { useState, type FormEvent } from 'react';
import type { OrderForm as Form } from './orders.ts';

/** An order by hand (`withProducts`), or a correction of one. */
export function OrderForm({ first, withProducts = false, busy, action, onSave }: { first: Form; withProducts?: boolean; busy: boolean; action: string; onSave: (form: Form) => void }) {
  const [form, setForm] = useState(first);
  const field = (name: keyof Form) => ({ value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) });
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(form);
  };
  return (
    <form className="form" onSubmit={save}>
      <label>
        Shop
        <input required {...field('shop')} />
      </label>
      {withProducts && (
        <label>
          What you ordered, one a line
          <textarea rows={3} {...field('products')} />
        </label>
      )}
      <div className="two">
        <label>
          Ordered on
          <input type="date" required {...field('orderedOn')} />
        </label>
        <label>
          Should come on
          <input type="date" {...field('expectedOn')} />
        </label>
      </div>
      <div className="two">
        <label>
          Total
          <input inputMode="decimal" {...field('total')} />
        </label>
        <label>
          Currency
          <input {...field('currency')} />
        </label>
      </div>
      <label>
        Order number
        <input {...field('orderNumber')} />
      </label>
      <button className="btn primary" disabled={busy || form.shop.trim() === ''}>
        {action}
      </button>
    </form>
  );
}
