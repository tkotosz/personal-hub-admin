import { SERVICES, type ServiceId } from '../services.ts';
import { activitiesWidgets } from './widgets/activities.tsx';
import { automationsWidgets } from './widgets/automations.tsx';
import { billsWidgets } from './widgets/bills.tsx';
import { brainWidgets } from './widgets/brain.tsx';
import { connectionsWidgets } from './widgets/connections.tsx';
import { exploreWidgets } from './widgets/explore.tsx';
import { filesWidgets } from './widgets/files.tsx';
import { foodWidgets } from './widgets/food.tsx';
import { healthWidgets } from './widgets/health.tsx';
import { inventoryWidgets } from './widgets/inventory.tsx';
import { journalWidgets } from './widgets/journal.tsx';
import { mailWidgets } from './widgets/mail.tsx';
import { mediaWidgets } from './widgets/media.tsx';
import { notificationsWidgets } from './widgets/notifications.tsx';
import { searchWidgets } from './widgets/search.tsx';
import { sharesWidgets } from './widgets/shares.tsx';
import { syncWidgets } from './widgets/sync.tsx';
import { videosWidgets } from './widgets/videos.tsx';
import { weatherWidgets } from './widgets/weather.tsx';
import type { Widget } from './widget.ts';

/** Every widget Home can show, by service in the Apps order. */
export const CATALOG: Widget[] = [
  ...activitiesWidgets,
  ...exploreWidgets,
  ...healthWidgets,
  ...foodWidgets,
  ...weatherWidgets,
  ...videosWidgets,
  ...mediaWidgets,
  ...syncWidgets,
  ...inventoryWidgets,
  ...billsWidgets,
  ...mailWidgets,
  ...filesWidgets,
  ...sharesWidgets,
  ...notificationsWidgets,
  ...automationsWidgets,
  ...connectionsWidgets,
  ...brainWidgets,
  ...journalWidgets,
  ...searchWidgets,
].sort(
  (a, b) => SERVICES.findIndex((s) => s.id === a.service) - SERVICES.findIndex((s) => s.id === b.service),
);

const BY_ID = new Map(CATALOG.map((w) => [w.id, w]));

export const widgetById = (id: string): Widget | undefined => BY_ID.get(id);

export const widgetsOf = (service: ServiceId): Widget[] => CATALOG.filter((w) => w.service === service);
