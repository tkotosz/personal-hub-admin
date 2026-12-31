import { useEffect, useRef } from 'react';
import { weightProblem } from './weights.ts';

type Props = { value: string; onChange: (text: string) => void; required?: boolean; autoFocus?: boolean };

/** A weight as it is typed. Its form is not sent while the text is none: what could not be read would be saved as "no weight". */
export function WeightInput({ value, onChange, ...more }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.setCustomValidity(weightProblem(value)), [value]);
  return <input ref={input} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} {...more} />;
}
