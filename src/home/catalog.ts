import { SERVICES, type ServiceId } from '../services.ts';
import { activitiesWidgets } from './widgets/activities.tsx';
import { filesWidgets } from './widgets/files.tsx';
import { mattersWidgets } from './widgets/matters.tsx';
import { notificationsWidgets } from './widgets/notifications.tsx';
import type { Widget } from './widget.ts';

/** Every widget Home can show, by service in the Apps order. */
export const CATALOG: Widget[] = [...mattersWidgets, ...activitiesWidgets, ...filesWidgets, ...notificationsWidgets].sort(
  (a, b) => SERVICES.findIndex((s) => s.id === a.service) - SERVICES.findIndex((s) => s.id === b.service),
);

const BY_ID = new Map(CATALOG.map((w) => [w.id, w]));

export const widgetById = (id: string): Widget | undefined => BY_ID.get(id);

export const widgetsOf = (service: ServiceId): Widget[] => CATALOG.filter((w) => w.service === service);
