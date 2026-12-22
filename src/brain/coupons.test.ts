import { afterEach, describe, expect, it, vi } from 'vitest';
import { barcodeSvg } from './Barcode.tsx';
import { couponId, couponPath, markCouponUsed, openCoupons, standing, usedDay, validDays, type CouponProperties, type ListedCoupon } from './coupons.ts';

const now = new Date(2031, 4, 14, 10, 0);
/** Valid from the start of the first day to the end of the last one, as the hub keeps them. */
const coupon = (id: string, from: number, to: number, properties: CouponProperties = {}): ListedCoupon => ({
  id: `owner/${id}`,
  title: id,
  happenedFrom: new Date(2031, 4, from).toISOString(),
  happenedTo: new Date(2031, 4, to, 23, 59, 59).toISOString(),
  properties,
});

describe('coupons', () => {
  it('lists the open ones: valid now, then later, the soonest to end first', () => {
    const { valid, later } = openCoupons(
      [coupon('later-long', 16, 30), coupon('long', 1, 30), coupon('today', 1, 14), coupon('over', 1, 13), coupon('used', 1, 30, { used_on: '2031-05-10' }), coupon('later', 15, 20)],
      now,
    );
    expect(valid.map((c) => c.title)).toEqual(['today', 'long']);
    expect(later.map((c) => c.title)).toEqual(['later', 'later-long']);
  });

  it('keeps those without days, after those that end', () => {
    const always = { ...coupon('always', 1, 1), happenedFrom: null, happenedTo: null };
    expect(openCoupons([always, coupon('long', 1, 30)], now).valid.map((c) => c.title)).toEqual(['long', 'always']);
  });

  it.each([
    [coupon('c', 1, 14), 'last day', 'warn'],
    [coupon('c', 1, 15), '1 day left', 'warn'],
    [coupon('c', 1, 23), '9 days left', 'ok'],
    [coupon('c', 15, 23), 'starts in 1 day', 'plain'],
    [coupon('c', 1, 13), 'over', 'plain'],
    [coupon('c', 1, 13, { used_on: '2031-05-12' }), 'used on Mon, 12 May', 'plain'],
  ])('says where it stands', (c, text, tone) => {
    // en-GB writes the comma in some versions only
    expect({ ...standing(c, now), text: standing(c, now).text.replace(/(Mon) /, '$1, ') }).toEqual({ text, tone });
  });

  it('writes the valid days, both included', () => {
    expect(validDays(coupon('c', 1, 14)).replaceAll(',', '')).toBe('Thu 1 May – Wed 14 May');
  });

  it('was used today, or on its last day when that is over', () => {
    expect(usedDay(coupon('c', 1, 20), now)).toBe('2031-05-14');
    expect(usedDay(coupon('c', 1, 13), now)).toBe('2031-05-13');
  });

  it('has an address made of its memory', () => {
    expect(couponPath('owner/abc')).toBe('/coupons/abc');
    expect(couponId('/coupons/abc')).toBe('owner/abc');
  });
});

describe('marking one used', () => {
  afterEach(() => vi.unstubAllGlobals());

  const kept = (properties: CouponProperties) => ({ brainMemory: { ...coupon('c', 1, 20, properties), kind: 'COUPON', deletedAt: null, notes: [], links: [] } });
  /** Answers the operations by name, and keeps what was sent. */
  const answers = (byName: Record<string, unknown>) => {
    const sent: { name: string; variables: unknown }[] = [];
    vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
      const { query, variables } = JSON.parse(body) as { query: string; variables: unknown };
      const name = /(?:query|mutation) (\w+)/.exec(query)![1];
      sent.push({ name, variables });
      return { status: 200, json: async () => ({ data: byName[name] }) };
    });
    return sent;
  };
  const ok = { userErrors: [] };
  const noReminder = { userErrors: [{ path: ['sourceRevision'], code: 'INVALID_REMINDER', message: 'made-up' }] };

  it('keeps its other properties, and stops its alerts', async () => {
    const sent = answers({ Coupon: kept({ barcode: '123', barcode_format: 'code128' }), UseCoupon: { changeBrainMemory: ok }, StopCouponAlerts: { withdrawAutomationReminder: ok } });
    expect(await markCouponUsed('t', 'owner/c', now)).toEqual(ok);
    expect(sent.slice(1)).toEqual([
      { name: 'UseCoupon', variables: { input: { memoryId: 'owner/c', properties: { barcode: '123', barcode_format: 'code128', used_on: '2031-05-14' }, reason: 'used the coupon' } } },
      { name: 'StopCouponAlerts', variables: { key: 'coupon:owner/c' } },
    ]);
  });

  it('keeps the day of one used already, and accepts one without a reminder', async () => {
    const sent = answers({ Coupon: kept({ used_on: '2031-05-10' }), StopCouponAlerts: { withdrawAutomationReminder: noReminder } });
    expect(await markCouponUsed('t', 'owner/c', now)).toEqual(ok);
    expect(sent.map((s) => s.name)).toEqual(['Coupon', 'StopCouponAlerts']);
  });

  it('says so when the alerts could not be stopped', async () => {
    answers({ Coupon: kept({}), UseCoupon: { changeBrainMemory: ok }, StopCouponAlerts: { withdrawAutomationReminder: { userErrors: [{ path: null, code: 'X', message: 'made-up' }] } } });
    await expect(markCouponUsed('t', 'owner/c', now)).rejects.toThrow(/marked used, but its alerts could not be stopped.*made-up/);
  });

  it('leaves the alerts when the brain refuses the change', async () => {
    const refused = { userErrors: [{ path: ['properties'], code: 'INVALID', message: 'made-up' }] };
    const sent = answers({ Coupon: kept({}), UseCoupon: { changeBrainMemory: refused } });
    expect(await markCouponUsed('t', 'owner/c', now)).toEqual(refused);
    expect(sent.map((s) => s.name)).toEqual(['Coupon', 'UseCoupon']);
  });
});

describe('the barcode', () => {
  it.each([
    ['code128', '1234567890128'],
    ['ean13', '1234567890128'],
    ['qr', 'made-up'],
  ])('draws %s', (format, text) => {
    expect(barcodeSvg(text, format)).toMatch(/^<svg [^>]*viewBox/);
  });

  it('draws nothing for a wrong check digit or an unknown format', () => {
    expect(barcodeSvg('1234567890123', 'ean13')).toBeNull();
    expect(barcodeSvg('123', 'aztec')).toBeNull();
  });
});
