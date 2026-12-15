/**
 * The hub's services as this app shows them: a name, a sign and a color for widgets and the Apps
 * grid, the address of their pages, and the root query field that tells whether the service is
 * in the composed API (the platform runs it).
 */
export type ServiceId =
  | 'matters'
  | 'activities'
  | 'wornways'
  | 'media'
  | 'inventory'
  | 'bills'
  | 'mail'
  | 'files'
  | 'shares'
  | 'notifications'
  | 'automations'
  | 'connections'
  | 'search';

export type Service = {
  id: ServiceId;
  name: string;
  /** One character, drawn in the service's color. */
  sign: string;
  /** Where its pages start. */
  path: string;
  /** A root query field only this service answers: in the composed API means it runs. */
  field: string;
  /** Whether this app has its pages yet (they are built phase by phase). */
  pages: boolean;
};

export const SERVICES: Service[] = [
  { id: 'matters', name: 'Matters', sign: '☑', path: '/matters', field: 'agenda', pages: true },
  { id: 'activities', name: 'Activities', sign: '⚲', path: '/activities', field: 'activities', pages: true },
  { id: 'wornways', name: 'Videos', sign: '▶', path: '/videos', field: 'videos', pages: false },
  { id: 'media', name: 'Media', sign: '◫', path: '/media', field: 'mediaEntries', pages: false },
  { id: 'inventory', name: 'Inventory', sign: '⬡', path: '/inventory', field: 'items', pages: false },
  { id: 'bills', name: 'Bills', sign: '₣', path: '/bills', field: 'bills', pages: false },
  { id: 'mail', name: 'Mail', sign: '✉', path: '/mail', field: 'mailStatus', pages: false },
  { id: 'files', name: 'Files', sign: '▤', path: '/browse', field: 'folders', pages: true },
  { id: 'shares', name: 'Shares', sign: '⇗', path: '/shares', field: 'shares', pages: false },
  { id: 'notifications', name: 'Notifications', sign: '◔', path: '/notifications', field: 'notifications', pages: true },
  { id: 'automations', name: 'Automations', sign: '↻', path: '/automations', field: 'automationRules', pages: false },
  { id: 'connections', name: 'Connections', sign: '⚿', path: '/connections', field: 'connectionsStatus', pages: false },
  { id: 'search', name: 'Search', sign: '⌕', path: '/search', field: 'search', pages: true },
];

export const service = (id: ServiceId): Service => SERVICES.find((s) => s.id === id)!;

/** The service whose pages are at the address, if any. */
export function serviceAt(path: string): Service | null {
  return SERVICES.find((s) => path === s.path || path.startsWith(`${s.path}/`)) ?? null;
}
