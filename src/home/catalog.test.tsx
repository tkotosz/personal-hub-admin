// Every widget's query runs against the snapshot of the composed admin API (and the planned
// preferences API), with made-up answers, and the answer is drawn: a field the API does not
// answer, a wrong variable or a drawing that breaks on a well-shaped answer fails here.
import { readFileSync } from 'node:fs';
import { addMocksToSchema } from '@graphql-tools/mock';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { graphql } from 'graphql';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SERVICES } from '../services.ts';
import { CATALOG, widgetById } from './catalog.ts';
import { defaultLayout } from './layout.ts';
import { rootFields } from './widget.ts';

const typeDefs = readFileSync(new URL('../../schema/admin.graphql', import.meta.url), 'utf8');
const schema = addMocksToSchema({
  schema: makeExecutableSchema({ typeDefs }),
  mocks: { PageInfo: () => ({ hasNextPage: false }), DateTime: () => new Date().toISOString(), String: () => 'Made-up', Int: () => 3, Float: () => 1234.5, JSON: () => ({}), WeatherPlace: () => ({ timeZone: 'UTC' }) },
});
const now = new Date();

describe('the catalog', () => {
  it('has unique ids named after their service', () => {
    expect(new Set(CATALOG.map((w) => w.id)).size).toBe(CATALOG.length);
    // Tálválogató's tile began at sync; saved layouts still name it so.
    for (const w of CATALOG) expect(w.id.startsWith(`${w.id === 'sync.lunch' ? 'sync' : w.service}.`), w.id).toBe(true);
  });

  it('holds every widget of the default layouts', () => {
    for (const kind of ['phone', 'wide'] as const) {
      for (const placed of defaultLayout(kind)) {
        const widget = widgetById(placed.widget);
        expect(widget, placed.widget).toBeDefined();
        expect(placed.option === null ? undefined : widget!.options?.some((o) => o.key === placed.option), placed.widget).not.toBe(false);
      }
    }
  });

  it("asks for the service's own fields", () => {
    for (const w of CATALOG) {
      if (w.query === undefined) continue;
      expect(rootFields(w.query).length, w.id).toBeGreaterThan(0);
    }
    expect(SERVICES.length).toBe(20);
  });
});

describe.each(CATALOG.flatMap((w) => (w.options ?? [{ key: null }]).map((o) => [w.id, o.key] as const)))('%s (%s)', (id, option) => {
  const widget = widgetById(id)!;

  it('runs against the composed API and draws the answer', async () => {
    let data: unknown = null;
    if (widget.query !== undefined) {
      const result = await graphql({ schema, source: widget.query, variableValues: widget.variables?.(option, now) ?? {} });
      expect(result.errors ?? [], JSON.stringify(result.errors)).toEqual([]);
      data = result.data;
    }
    if (widget.more !== undefined) {
      data = await widget.more(data, async (query, variables) => {
        const more = await graphql({ schema, source: query, variableValues: variables });
        expect(more.errors ?? [], JSON.stringify(more.errors)).toEqual([]);
        return more.data;
      }, option, new Set(Object.keys(schema.getQueryType()!.getFields())));
    }
    expect(renderToStaticMarkup(<>{widget.draw(data, option, now)}</>)).not.toBe('');
    expect(widget.link(option, data as never)).toMatch(/^\//);
  });
});
