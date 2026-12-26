import { useCallback, useMemo, useState } from 'react';
import { ACTIVITY_FILTERS, addressWith, filtersOf, type FilterKind, type Filters } from './filters.ts';

/** The filters in the page's address (those the page `has`), and what changes them there. */
export function useFilters(path: string, search: URLSearchParams, navigate: (to: string) => void, has: readonly FilterKind[] = ACTIVITY_FILTERS): [Filters, (filters: Filters) => void] {
  const query = search.toString();
  // A place is not in the address: moving one leaves the address as it was.
  const [changes, setChanges] = useState(0);
  const filters = useMemo(() => filtersOf(new URLSearchParams(query), sessionStorage, has), [query, changes, has]);
  const change = useCallback(
    (next: Filters) => {
      navigate(addressWith(path, next));
      setChanges((n) => n + 1);
    },
    [path, navigate],
  );
  return [filters, change];
}
