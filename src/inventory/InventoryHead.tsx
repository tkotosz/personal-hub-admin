import type { ReactNode } from 'react';
import { useAvailable } from '../available.ts';
import { Chips, PageHead } from '../ui/parts.tsx';

export type InventoryTab = 'items' | 'kits' | 'purchases' | 'deadlines' | 'spending';
const TABS: { value: InventoryTab; label: string; to: string }[] = [
  { value: 'items', label: 'Things', to: '/inventory' },
  { value: 'kits', label: 'Kits', to: '/inventory/kits' },
  { value: 'purchases', label: 'Purchases', to: '/inventory?tab=purchases' },
  { value: 'deadlines', label: 'Warranties', to: '/inventory?tab=deadlines' },
  { value: 'spending', label: 'Spending', to: '/inventory?tab=spending' },
];

/** The heading and the tabs of the inventory's pages, with what adds something to the open one. */
export function InventoryHead({ tab, navigate, children }: { tab: InventoryTab; navigate: (to: string) => void; children: ReactNode }) {
  const { queries } = useAvailable();
  const tabs = TABS.filter(({ value }) => value !== 'kits' || queries.has('inventoryKits'));
  return (
    <>
      <PageHead title="Inventory">{children}</PageHead>
      <Chips label="Part" value={tab} choices={tabs} onChange={(next) => navigate(TABS.find(({ value }) => value === next)!.to)} />
    </>
  );
}
