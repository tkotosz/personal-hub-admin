import { when } from '@tkotosz/adventure-kit/words';
import type { ServiceHealth, ServiceStates } from './api.ts';

/** Where the line on top comes from; `null`: the journal itself did not answer. */
export type Known = ServiceStates | null;

export type Line = { tone: 'ok' | 'warn' | 'bad' | 'plain'; title: string; sub: string };

/** The services in one line: never "works" unless somebody looked. */
export function lineOf(states: Known, now: Date = new Date()): Line {
  if (states === null) return { tone: 'plain', title: 'Not known how the services are', sub: 'The journal did not answer.' };
  const named = (health: ServiceHealth) => states.services.filter((s) => s.health === health).map((s) => s.service);
  const failing = named('FAILING');
  const attention = named('ATTENTION');
  const unknown = named('UNKNOWN');
  const checked = states.checkedAt === null ? null : when(states.checkedAt, now);

  if (failing.length + attention.length === 0 && (unknown.length > 0 || checked === null)) {
    return {
      tone: 'plain',
      title: 'Not known how the services are',
      sub: checked === null ? 'Grafana has never answered: connect it on the Connections page.' : `Grafana last answered: ${checked}.`,
    };
  }
  if (failing.length + attention.length === 0) return { tone: 'ok', title: 'Everything works', sub: `${states.services.length} services, checked ${checked}` };

  const title = [
    ...(failing.length > 0 ? [`${names(failing)} ${failing.length === 1 ? 'does' : 'do'} not work`] : []),
    ...(attention.length > 0 ? [`${names(attention)} ${attention.length === 1 ? 'needs' : 'need'} you`] : []),
  ].join(' · ');
  const rest = unknown.length > 0 ? 'nobody knows how the others are' : 'the others work';
  return { tone: failing.length > 0 ? 'bad' : 'warn', title, sub: `${rest}, checked ${checked ?? 'never'}` };
}

/** `mail`, `mail and bills`, `mail, bills and 3 more`. */
function names(all: string[]): string {
  if (all.length > 3) return `${all.slice(0, 2).join(', ')} and ${all.length - 2} more`;
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}

/** How long a problem lasted: `less than a minute`, `18 min`, `2 h 5 min`, `3 days`. */
export function lasted(since: string, endedAt: string): string {
  const minutes = Math.floor((new Date(endedAt).getTime() - new Date(since).getTime()) / 60_000);
  if (minutes < 1) return 'less than a minute';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h${minutes % 60 === 0 ? '' : ` ${minutes % 60} min`}`;
  return `${Math.floor(minutes / 1440)} days`;
}
