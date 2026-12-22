import { describe, expect, it } from 'vitest';
import type { ServiceHealth, ServiceStates } from './api.ts';
import { lasted, lineOf } from './states.ts';

const NOW = new Date('2026-12-22T12:00:00Z');

function states(healths: Record<string, ServiceHealth>, checkedAt: string | null = '2026-12-22T11:59:40Z'): ServiceStates {
  return { checkedAt, services: Object.entries(healths).map(([service, health]) => ({ service, health, since: null, problems: [] })) };
}

describe('the services in one line', () => {
  it('says that everything works when every service was looked at and is all right', () => {
    expect(lineOf(states({ bills: 'OK', mail: 'OK' }), NOW)).toEqual({ tone: 'ok', title: 'Everything works', sub: '2 services, checked just now' });
  });

  it('names what fails first, then what needs the owner', () => {
    expect(lineOf(states({ activities: 'ATTENTION', bills: 'OK', mail: 'FAILING' }), NOW)).toEqual({
      tone: 'bad',
      title: 'mail does not work · activities needs you',
      sub: 'the others work, checked just now',
    });
    expect(lineOf(states({ activities: 'ATTENTION', bills: 'ATTENTION' }), NOW)).toMatchObject({ tone: 'warn', title: 'activities and bills need you' });
    expect(lineOf(states({ a: 'FAILING', b: 'FAILING', c: 'FAILING' }), NOW).title).toBe('a, b and c do not work');
    expect(lineOf(states({ a: 'FAILING', b: 'FAILING', c: 'FAILING', d: 'FAILING' }), NOW).title).toBe('a, b and 2 more do not work');
  });

  it('never says that something works when nobody knows', () => {
    const title = 'Not known how the services are';
    expect(lineOf(null, NOW)).toMatchObject({ tone: 'plain', title });
    expect(lineOf(states({ bills: 'UNKNOWN' }, null), NOW)).toMatchObject({ tone: 'plain', title, sub: 'Grafana has never answered: connect it on the Connections page.' });
    expect(lineOf(states({ bills: 'UNKNOWN' }, '2026-12-22T11:30:00Z'), NOW)).toMatchObject({ tone: 'plain', title, sub: 'Grafana last answered: 30 min ago.' });
    expect(lineOf(states({}, null), NOW).tone).toBe('plain');
    expect(lineOf(states({ bills: 'UNKNOWN', 'telemetry-collector': 'FAILING' }), NOW)).toMatchObject({
      title: 'telemetry-collector does not work',
      sub: 'nobody knows how the others are, checked just now',
    });
  });

  it('says how long a problem lasted', () => {
    const until = (end: string) => lasted('2026-12-22T10:00:00Z', end);
    expect([until('2026-12-22T10:00:40Z'), until('2026-12-22T10:18:59Z'), until('2026-12-22T12:05:00Z'), until('2026-12-22T12:00:00Z'), until('2026-12-25T10:00:00Z')]).toEqual([
      'less than a minute',
      '18 min',
      '2 h 5 min',
      '2 h',
      '3 days',
    ]);
  });
});
