import { Kind, parse, type OperationDefinitionNode } from 'graphql';
import type { ReactNode } from 'react';
import type { ServiceId } from '../services.ts';

/**
 * A widget on Home: part of this app, not of a service. It runs one query against the admin API,
 * draws the answer, and leads to the service's page at the part it shows.
 *
 * - tile: half the width on the phone, a number or a word with a line under it;
 * - list: the whole width, three to five rows;
 * - visual: the whole width, a track, covers or bars.
 */
export type Shape = 'tile' | 'list' | 'visual';

export type WidgetOption = { key: string; label: string };

/** Runs one query against the admin API and gives its data. */
export type Ask = (query: string, variables: Record<string, unknown>) => Promise<unknown>;

export type Widget<T = unknown> = {
  /** `<service>.<name>`, kept in saved layouts: never rename one. */
  id: string;
  service: ServiceId;
  title: string;
  /** One line, for "Add more". */
  description: string;
  shape: Shape;
  /** At most one option: a few fixed choices, the first is the default. */
  options?: WidgetOption[];
  /** Live choices are loaded when editing. The saved key is also its display label. */
  loadOptions?: (token: string) => Promise<string[]>;
  /** One named GraphQL operation; none for a widget that only leads somewhere (Search). */
  query?: string;
  /** Set false for answers that should only live in memory. */
  persist?: boolean;
  variables?: (option: string | null, now: Date) => Record<string, unknown>;
  /**
   * A second step after the query, for a widget that must read each row it listed (a message's
   * subject): `ask` runs one more query against the admin API. Its answer is what `draw` gets.
   */
  more?: (data: T, ask: Ask, option: string | null) => Promise<T>;
  draw: (data: T, option: string | null, now: Date) => ReactNode;
  /** The page (and the part of it) the widget opens; the answer, when there is one, for a widget showing one thing. */
  link: (option: string | null, data: T | null) => string;
};

/** Keeps a widget's answer type inside its own definition; the catalog holds them all alike. */
export function defineWidget<T>(widget: Widget<T>): Widget {
  return widget as unknown as Widget;
}

/** The root query fields an operation asks for: all of them must be in the composed API. */
export function rootFields(query: string): string[] {
  const operation = parse(query).definitions.find((d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION);
  if (operation === undefined) return [];
  return operation.selectionSet.selections.flatMap((s) => (s.kind === Kind.FIELD ? [s.name.value] : []));
}

/** The words of the option chosen (or the default one); null for a widget without options. */
export function optionLabel(widget: Pick<Widget, 'options' | 'loadOptions'>, option: string | null): string | null {
  if (widget.loadOptions) return option;
  if (widget.options === undefined) return null;
  return (widget.options.find((o) => o.key === option) ?? widget.options[0]).label;
}
