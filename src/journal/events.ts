import type { ServiceId } from '../services.ts';

/** `files.searchDocument.updated` → `Search document updated`: the type without its service, as words. */
export function eventName(type: string): string {
  const words = type
    .split('.')
    .slice(1)
    .join(' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Who sent it, and to whom: `bills → automations, notifier`. */
export function route(source: string, receivedBy: string[]): string {
  return receivedBy.length === 0 ? source : `${source} → ${receivedBy.join(', ')}`;
}

/** The ones to choose from; any other (a new agent) is written as it names itself. */
export const ACTORS = ['owner', 'claude', 'chatgpt', 'gemini', 'muse', 'automations', 'system'];

/** Who did it, as words: `owner` → `You`. */
export function actorName(actor: string): string {
  switch (actor) {
    case 'owner':
      return 'You';
    case 'automations':
      return 'A rule';
    case 'system':
      return 'The system';
    case 'chatgpt':
      return 'ChatGPT';
    default:
      return actor.charAt(0).toUpperCase() + actor.slice(1);
  }
}

/** The app's sign for a service of the platform; null for one without pages here (admin-mcp, backup). */
export function signOf(source: string): ServiceId | null {
  switch (source) {
    case 'notifier':
      return 'notifications';
    case 'activities':
    case 'explore':
    case 'wornways':
    case 'media':
    case 'inventory':
    case 'bills':
    case 'mail':
    case 'files':
    case 'shares':
    case 'automations':
    case 'connections':
    case 'sync':
    case 'brain':
    case 'search':
      return source;
    default:
      return null;
  }
}

/** The day and time to the second: events of a chain are often a moment apart. */
export function moment(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
