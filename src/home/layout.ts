/**
 * Home's layout: the ordered widgets with their options. One for the phone and one for wide
 * screens, chosen by the screen's width when Home opens. Every operation here is pure and returns
 * a new layout; Edit Home works on a copy and Save keeps it.
 */
export type Placed = { widget: string; option: string | null };
export type Layout = Placed[];
export type DeviceKind = 'phone' | 'wide';

/** What the layout operations need to know of a widget. */
export type WidgetInfo = { id: string; loadOptions?: (token: string) => Promise<string[]>; options?: { key: string }[] };

/** Under 700 px wide: the phone layout (and the tab bar); wider: the wide one (and the rail). */
export const PHONE_MAX_WIDTH = 700;
export const deviceKind = (width: number): DeviceKind => (width < PHONE_MAX_WIDTH ? 'phone' : 'wide');

/** The key the layout is kept under in the hub's preferences. */
export const preferencesKey = (kind: DeviceKind): string => `dashboard.${kind}`;

/** Options not yet on Home for this widget; for a widget without options, none once it is on. */
export function unusedOptions(layout: Layout, widget: WidgetInfo): (string | null)[] {
  const used = layout.filter((p) => p.widget === widget.id).map((p) => p.option);
  if (widget.options === undefined) return used.length === 0 ? [null] : [];
  return widget.options.map((o) => o.key).filter((key) => !used.includes(key));
}

/** Whether "Add more" offers the widget: it is not on Home, or it is with an option still unused. */
export const canAdd = (layout: Layout, widget: WidgetInfo): boolean => !!widget.loadOptions || unusedOptions(layout, widget).length > 0;

/** Adds the widget at the end, with its first unused option; unchanged when it cannot be added. */
export function add(layout: Layout, widget: WidgetInfo): Layout {
  const [option] = unusedOptions(layout, widget);
  return option === undefined ? layout : [...layout, { widget: widget.id, option }];
}

export function remove(layout: Layout, index: number): Layout {
  return layout.filter((_, i) => i !== index);
}

/** Moves the widget at `from` to `to` (both indexes in the layout as it is). */
export function move(layout: Layout, from: number, to: number): Layout {
  if (from === to || from < 0 || from >= layout.length || to < 0 || to >= layout.length) return layout;
  const next = [...layout];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function setOption(layout: Layout, index: number, option: string): Layout {
  return layout.map((p, i) => (i === index ? { ...p, option } : p));
}

/** The default layouts, until the owner saves one: built from phase 1's widgets. */
const DEFAULTS: Record<DeviceKind, [string, string | null][]> = {
  phone: [
    ['automations.due', 'today'],
    ['activities.totals', 'week'],
    ['automations.failed', null],
    ['activities.latest', null],
    ['automations.upcoming', null],
    ['files.inbox', null],
    ['notifications.failed', null],
    ['notifications.latest', null],
    ['activities.recent', null],
  ],
  wide: [
    ['automations.due', 'week'],
    ['activities.latest', null],
    ['activities.totals', 'week'],
    ['activities.totals', 'month'],
    ['automations.failed', null],
    ['files.inbox', null],
    ['automations.upcoming', null],
    ['activities.weeks', null],
    ['notifications.latest', null],
    ['files.recent', null],
    ['activities.sync', null],
    ['notifications.failed', null],
  ],
};

export function defaultLayout(kind: DeviceKind): Layout {
  return DEFAULTS[kind].map(([widget, option]) => ({ widget, option }));
}

/**
 * A saved layout document (`{ widgets: [{ widget, option }] }`) as a layout: widgets the app no
 * longer knows are dropped, an option it does not know becomes the widget's first. Null when the
 * document is no layout at all.
 */
export function fromDocument(document: unknown, known: (id: string) => WidgetInfo | undefined): Layout | null {
  if (typeof document !== 'object' || document === null || !Array.isArray((document as { widgets?: unknown }).widgets)) return null;
  const layout: Layout = [];
  for (const entry of (document as { widgets: unknown[] }).widgets) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { widget: id, option } = entry as { widget?: unknown; option?: unknown };
    const widget = typeof id === 'string' ? known(id) : undefined;
    if (widget === undefined) continue;
    // A saved tag survives a missing service or a tag with no remaining matters.
    if (widget.loadOptions) {
      if (typeof option === 'string' && option.trim() && !layout.some(p => p.widget === id && p.option === option)) {
        layout.push({ widget: widget.id, option });
      }
      continue;
    }
    const options = widget.options?.map((o) => o.key);
    const chosen = options === undefined ? null : typeof option === 'string' && options.includes(option) ? option : options[0];
    layout.push({ widget: widget.id, option: chosen });
  }
  return layout;
}

export function toDocument(layout: Layout): { widgets: Placed[] } {
  return { widgets: layout.map(({ widget, option }) => ({ widget, option })) };
}
