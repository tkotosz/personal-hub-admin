import { useEffect, useState } from 'react';
import type { Dish, WeekKey } from './core/types.ts';

/**
 * The menu of the week on the screen, loaded when the week is chosen and again when `version` changes; until then, or
 * when that fails, the one it had stays. `load` is used as it is at the time.
 */
export function useMenu(week: WeekKey, version: string | null, load: (week: WeekKey) => Promise<Dish[]>) {
  const [menus, setMenus] = useState<Record<WeekKey, { version: string | null; dishes: Dish[] } | undefined>>({});
  const [failed, setFailed] = useState<WeekKey | null>(null);
  const menu = menus[week];
  const wanted = week !== '' && failed !== week && (menu === undefined || menu.version !== version);
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    load(week).then(
      dishes => {
        if (current) setMenus(before => ({ ...before, [week]: { version, dishes } }));
      },
      () => {
        if (current) setFailed(week);
      },
    );
    return () => {
      current = false;
    };
  }, [week, version, wanted]);
  return { dishes: menu?.dishes, failed: failed === week, retry: () => setFailed(null) };
}
