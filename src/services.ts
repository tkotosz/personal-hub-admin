import type { ReactNode } from 'react';
import { parcel } from './orders/sign.tsx';
import { tent } from './trips/sign.tsx';
import { bell } from './ui/bell.tsx';

/**
 * The hub's services as this app shows them: a name, a sign and a color for widgets and the Apps
 * grid, the address of their pages, and the root query field that tells whether the service is
 * in the composed API (the platform runs it).
 */
export type ServiceId =
  | 'activities'
  | 'explore'
  | 'trips'
  | 'health'
  | 'food'
  | 'weather'
  | 'wornways'
  | 'photos'
  | 'media'
  | 'inventory'
  | 'bills'
  | 'mail'
  | 'files'
  | 'shares'
  | 'notifications'
  | 'automations'
  | 'connections'
  | 'sync'
  | 'brain'
  | 'journal'
  | 'search';

export type Service = {
  id: ServiceId;
  name: string;
  /** One character (or a drawn sign, such as Notifications' bell), in the service's color. */
  sign: ReactNode;
  /** Where its pages start. */
  path: string;
  /** A root query field only this service answers: in the composed API means it runs. */
  field: string;
};

export const SERVICES: Service[] = [
  { id: 'activities', name: 'Activities', sign: '⚲', path: '/activities', field: 'activities' },
  { id: 'explore', name: 'Explore', sign: '⚑\uFE0E', path: '/explore', field: 'exploreCountries' },
  { id: 'trips', name: 'Trips', sign: tent, path: '/trips', field: 'trips' },
  { id: 'health', name: 'Health', sign: '♥\uFE0E', path: '/weight', field: 'weighIns' },
  { id: 'food', name: 'Food', sign: '♨\uFE0E', path: '/food', field: 'foodDays' },
  { id: 'weather', name: 'Weather', sign: '☂\uFE0E', path: '/weather', field: 'weatherPlaces' },
  { id: 'wornways', name: 'Videos', sign: '▶', path: '/videos', field: 'videos' },
  { id: 'photos', name: 'Photos', sign: '▣', path: '/photos', field: 'photos' },
  { id: 'media', name: 'Media', sign: '◫', path: '/media', field: 'mediaEntries' },
  { id: 'inventory', name: 'Inventory', sign: '⬡', path: '/inventory', field: 'items' },
  { id: 'bills', name: 'Bills', sign: '₣', path: '/bills', field: 'bills' },
  { id: 'mail', name: 'Mail', sign: '✉', path: '/mail', field: 'mailStatus' },
  { id: 'files', name: 'Files', sign: '▤', path: '/browse', field: 'folders' },
  { id: 'shares', name: 'Shares', sign: '⇗', path: '/shares', field: 'shares' },
  { id: 'notifications', name: 'Notifications', sign: bell, path: '/notifications', field: 'notifications' },
  { id: 'automations', name: 'Automations', sign: '↻', path: '/automations', field: 'automationRules' },
  { id: 'connections', name: 'Connections', sign: '⚿', path: '/connections', field: 'connectionsStatus' },
  { id: 'sync', name: 'Sources', sign: '⇣', path: '/sources', field: 'syncSources' },
  { id: 'brain', name: 'Agents', sign: '✦', path: '/agents', field: 'brainGuidance' },
  { id: 'journal', name: 'Journal', sign: '≡', path: '/journal', field: 'journalEvents' },
  { id: 'search', name: 'Search', sign: '⌕', path: '/search', field: 'search' },
];

/** A page with a tile in Apps: a service's main one, or one beside it. */
export type AppPage = Pick<Service, 'name' | 'sign' | 'path' | 'field'> & { service: ServiceId };

const MORE_PAGES: AppPage[] = [
  { service: 'food', name: 'Tálválogató', sign: '☑\uFE0E', path: '/lunch', field: 'foodTeletalWeeks' },
  { service: 'activities', name: 'Routes', sign: '⌇', path: '/activities/map', field: 'activityOverview' },
  { service: 'activities', name: 'Summits', sign: '▲', path: '/summits', field: 'summits' },
  { service: 'explore', name: 'Towns', sign: '⌂', path: '/explore/towns', field: 'exploreTowns' },
  { service: 'explore', name: 'Places to visit', sign: '◎', path: '/places', field: 'spots' },
  { service: 'wornways', name: 'Wornways', sign: '∿', path: '/wornways', field: 'activities' },
  { service: 'inventory', name: 'Orders', sign: parcel, path: '/orders', field: 'pendingOrders' },
  { service: 'automations', name: 'To decide', sign: '⚖\uFE0E', path: '/decisions', field: 'automationDecisions' },
  { service: 'automations', name: 'Reminders', sign: '⏰\uFE0E', path: '/reminders', field: 'automationAgenda' },
  { service: 'mail', name: 'nilmail', sign: '⇄', path: '/mail/sort', field: 'mailConversations' },
  { service: 'brain', name: 'Brain', sign: '❋', path: '/brain/memories', field: 'brainSearch' },
  { service: 'brain', name: 'Coupons', sign: '✂', path: '/coupons', field: 'brainMemories' },
  { service: 'sync', name: 'Daybreak', sign: '☀', path: '/morning', field: 'syncEdition' },
  { service: 'sync', name: 'YouTube', sign: '▷', path: '/sources?youtube=1', field: 'syncYouTubeUploads' },
  { service: 'sync', name: 'Movie discoveries', sign: '✧', path: '/sources?movies=1', field: 'syncItems' },
  { service: 'sync', name: 'Upcoming releases', sign: '◷', path: '/sources?releases=HU', field: 'syncReleases' },
  { service: 'sync', name: 'Upcoming anime', sign: '❀', path: '/sources?anime=all', field: 'syncUpcomingAnime' },
  { service: 'sync', name: 'Anime season', sign: '⇆', path: '/anime', field: 'animeSeason' },
  { service: 'journal', name: 'Base', sign: '♜\uFE0E', path: '/base', field: 'journalEvents' },
];

/** What Apps shows: every service's page, its other pages right after it. Search has its own tab. */
export const APPS: AppPage[] = SERVICES.filter((s) => s.id !== 'search').flatMap(({ id, name, sign, path, field }) => [
  { service: id, name, sign, path, field },
  ...MORE_PAGES.filter((p) => p.service === id),
]);

export const service = (id: ServiceId): Service => SERVICES.find((s) => s.id === id)!;
