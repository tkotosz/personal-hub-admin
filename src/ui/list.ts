/** Changes to a list the owner arranges (Edit Home's widgets, Base's rooms). Each gives a new list. */
export function remove<T>(list: T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}

/** Moves the one at `from` to `to` (both indexes in the list as it is). */
export function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
