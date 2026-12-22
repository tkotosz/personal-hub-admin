import { COUPONS, couponPath, openCoupons, standing, validDays, type ListedCoupon } from '../../brain/coupons.ts';
import { Pill, Rows } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

const WEEK_MS = 7 * 86_400_000;

export const brainWidgets = [
  defineWidget<{ brainMemories: { nodes: ListedCoupon[] } }>({
    id: 'brain.coupons',
    service: 'brain',
    title: 'Coupons',
    description: 'Store coupons valid now or within a week',
    shape: 'list',
    query: COUPONS,
    variables: (_option, now) => ({ from: now.toISOString(), to: new Date(now.getTime() + WEEK_MS).toISOString() }),
    draw: ({ brainMemories }, _option, now) => {
      const { valid, later } = openCoupons(brainMemories.nodes, now);
      return (
        <Rows
          empty="No open coupons"
          rows={[...valid, ...later].slice(0, 5).map((c) => {
            const { text, tone } = standing(c, now);
            return { key: c.id, to: couponPath(c.id), title: c.title, sub: validDays(c), end: <Pill tone={tone}>{text}</Pill> };
          })}
        />
      );
    },
    link: () => '/coupons',
  }),
];
