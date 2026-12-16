import { money, type Money } from '../../inventory/api.ts';
import { count } from '../../ui/format.ts';
import { Pill, Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

export const inventoryWidgets = [
  defineWidget<{ warrantiesEnding: { kind: 'WARRANTY' | 'RETURN'; date: string; daysLeft: number; item: { id: string; name: string } }[] }>({
    id: 'inventory.warranties',
    service: 'inventory',
    title: 'Warranties ending',
    description: 'Warranties and returns ending within 60 days',
    shape: 'list',
    query: 'query InventoryWarrantiesEnding { warrantiesEnding(withinDays: 60) { kind date daysLeft item { id name } } }',
    draw: ({ warrantiesEnding }) => (
      <Rows
        empty="Nothing ends within 60 days"
        rows={warrantiesEnding.slice(0, 4).map((d) => ({
          key: `${d.kind}:${d.item.id}`,
          to: `/inventory?item=${d.item.id}`,
          title: d.item.name,
          sub: `${d.kind === 'WARRANTY' ? 'warranty ends' : 'return by'} ${d.date}`,
          end: <Pill tone={d.daysLeft <= 14 ? 'bad' : d.daysLeft <= 45 ? 'warn' : 'plain'}>{d.daysLeft === 0 ? 'today' : `${d.daysLeft} days`}</Pill>,
        }))}
      />
    ),
    link: () => '/inventory?tab=deadlines',
  }),
  defineWidget<{ purchases: { nodes: { id: string; shop: string; orderedOn: string; total: Money | null; items: { name: string }[] }[] } }>({
    id: 'inventory.purchases',
    service: 'inventory',
    title: 'Recent purchases',
    description: 'What you bought lately',
    shape: 'list',
    query: 'query InventoryRecentPurchases { purchases(first: 4) { nodes { id shop orderedOn total { amount currency } items { name } } } }',
    draw: ({ purchases }) => (
      <Rows empty="No purchases yet" rows={purchases.nodes.map((p) => ({ key: p.id, to: `/inventory?purchase=${p.id}`, title: p.shop, sub: p.items.map((i) => i.name).join(', '), end: `${money(p.total)} · ${p.orderedOn}` }))} />
    ),
    link: () => '/inventory?tab=purchases',
  }),
  defineWidget<{ itemSpending: { totals: Money[]; itemCount: number }[] }>({
    id: 'inventory.spending',
    service: 'inventory',
    title: 'Spending',
    description: 'What the things you got this year cost',
    shape: 'tile',
    query: 'query InventorySpendingThisYear($from: String) { itemSpending(groupBy: YEAR, from: $from) { totals { amount currency } itemCount } }',
    variables: (_option, now) => ({ from: `${now.getFullYear()}-01-01` }),
    draw: ({ itemSpending }) => {
      const year = itemSpending[0];
      if (year === undefined) return <Tile big="0" sub="nothing bought this year" />;
      const [first, ...rest] = year.totals;
      return <Tile big={first === undefined ? '0' : money(first)} sub={`${year.itemCount} things this year${rest.length > 0 ? ` · + ${rest.map(money).join(', ')}` : ''}`} small />;
    },
    link: () => '/inventory?tab=spending',
  }),
  defineWidget<{ items: { totalCount: number }; itemCategories: { id: string }[] }>({
    id: 'inventory.owned',
    service: 'inventory',
    title: 'Things owned',
    description: 'How many things are in use',
    shape: 'tile',
    query: 'query InventoryOwned { items(first: 1) { totalCount } itemCategories { id } }',
    draw: ({ items, itemCategories }) => <Tile big={count(items.totalCount)} sub={`in ${itemCategories.length} categories`} />,
    link: () => '/inventory',
  }),
];
