import { monthName } from '@tkotosz/adventure-kit/words';
import { amount, monthOf } from '../../bills/api.ts';
import { Bars, Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type Statements = { statements: { nodes: { id: string; propertyName: string | null; month: string; total: number | null; currency: string; sentAt: string | null }[] } };
type Totals = { currency: string; amount: number }[];

const STATEMENTS = 'nodes { id propertyName month total currency sentAt }';

/** The totals in the first currency (HUF), with a note of any other currency. */
function mainTotal(totals: Totals): { big: string; other: string } {
  const [first, ...rest] = totals;
  return { big: first === undefined ? '0' : amount(first.amount, first.currency), other: rest.map((t) => amount(t.amount, t.currency)).join(' + ') };
}

export const billsWidgets = [
  defineWidget<Statements>({
    id: 'bills.send',
    service: 'bills',
    title: 'Statements to send',
    description: 'Drafts for the tenants, not sent yet',
    shape: 'list',
    query: `query BillsToSend { statements(filter: { status: DRAFT }, first: 4) { ${STATEMENTS} } }`,
    draw: ({ statements }) => (
      <Rows empty="Nothing to send" rows={statements.nodes.map((s) => ({ key: s.id, to: `/bills?statement=${s.id}`, title: s.propertyName ?? 'A property', sub: s.month, end: amount(s.total, s.currency) }))} />
    ),
    link: () => '/bills?status=DRAFT',
  }),
  defineWidget<Statements>({
    id: 'bills.awaiting',
    service: 'bills',
    title: 'Awaiting payment',
    description: 'Statements sent and not paid yet',
    shape: 'list',
    query: `query BillsAwaitingPayment { statements(filter: { status: SENT }, first: 4) { ${STATEMENTS} } }`,
    draw: ({ statements }) => (
      <Rows
        empty="Everything is paid"
        rows={statements.nodes.map((s) => ({
          key: s.id,
          to: `/bills?statement=${s.id}`,
          title: s.propertyName ?? 'A property',
          sub: `${s.month}${s.sentAt === null ? '' : ` · sent ${new Date(s.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}`,
          end: amount(s.total, s.currency),
        }))}
      />
    ),
    link: () => '/bills?status=SENT',
  }),
  defineWidget<{ costs: { totals: Totals; unassigned: number } }>({
    id: 'bills.month',
    service: 'bills',
    title: 'This month',
    description: 'What the bills of this month come to',
    shape: 'tile',
    query: 'query BillsThisMonth($from: String!, $to: String!) { costs(from: $from, to: $to, groupBy: TYPE) { totals { currency amount } unassigned } }',
    variables: (_option, now) => ({ from: monthOf(now), to: monthOf(now) }),
    draw: ({ costs }) => {
      const { big, other } = mainTotal(costs.totals);
      const notes = [other, costs.unassigned > 0 ? `${costs.unassigned} not assigned` : ''].filter((n) => n !== '');
      return <Tile big={big} sub={notes.length === 0 ? 'in costs this month' : notes.join(' · ')} small />;
    },
    link: () => '/bills?tab=costs',
  }),
  defineWidget<{ recurringCosts: { month: string; costs: { amount: number }[]; perMonth: Totals } }>({
    id: 'bills.recurring',
    service: 'bills',
    title: 'Next recurring',
    description: 'The recurring costs of next month',
    shape: 'tile',
    query: 'query BillsNextRecurring($month: String) { recurringCosts(month: $month) { month costs { amount } perMonth { currency amount } } }',
    variables: (_option, now) => ({ month: monthOf(now, 1) }),
    draw: ({ recurringCosts }, _option, now) => {
      const due = recurringCosts.costs.reduce((sum, c) => sum + c.amount, 0);
      return <Tile big={amount(due)} sub={`${recurringCosts.costs.length} costs in ${monthName(Number(monthOf(now, 1).slice(5, 7)))}`} small />;
    },
    link: () => '/bills?tab=recurring',
  }),
  defineWidget<{ costs: { groups: { key: string; label: string; totals: Totals }[] } }>({
    id: 'bills.months',
    service: 'bills',
    title: 'Costs per month',
    description: 'The last 6 months as bars',
    shape: 'visual',
    query: 'query BillsCostsPerMonth($from: String!, $to: String!) { costs(from: $from, to: $to, groupBy: MONTH) { groups { key label totals { currency amount } } } }',
    variables: (_option, now) => ({ from: monthOf(now, -5), to: monthOf(now) }),
    draw: ({ costs }, _option, now) => {
      const months = Array.from({ length: 6 }, (_, i) => monthOf(now, i - 5));
      const byMonth = new Map(costs.groups.map((g) => [g.key, g.totals.find((t) => t.currency === 'HUF')?.amount ?? 0]));
      return <Bars values={months.map((m) => byMonth.get(m) ?? 0)} labels={months.map((m) => monthName(Number(m.slice(5, 7))).slice(0, 3))} service="bills" unit="HUF" />;
    },
    link: () => '/bills?tab=costs',
  }),
];
