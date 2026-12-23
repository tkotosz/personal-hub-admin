import { createContext, useContext } from 'react';
import { firstName, mindLabel, mindOf } from './makers.ts';

/** The owner's first name, from the login. */
export const OwnerName = createContext(firstName(undefined));

/** Whose memory it is, by its id (`claude/<uuid>`): a name in the color of its mind. */
export function MindLabel({ id }: { id: string }) {
  const owner = useContext(OwnerName);
  const mind = mindOf(id);
  return <span className={`pill mind ${mind.toLowerCase()}`}>{mindLabel(mind, owner)}</span>;
}
