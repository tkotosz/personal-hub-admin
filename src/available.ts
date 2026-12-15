import { createContext, useContext } from 'react';
import { graphql } from './api.ts';

/**
 * What the composed admin API answers now: its root query and mutation fields. A service that is
 * not running is not in the composition, so its widgets say "not available", its Quick add entry
 * and its "Add more" widgets are left out. Asked once when the app starts (gateway-admin answers
 * introspection).
 */
export type Available = { queries: ReadonlySet<string>; mutations: ReadonlySet<string> };

export async function loadAvailable(token: string): Promise<Available> {
  const data = await graphql<{ __schema: { queryType: { fields: { name: string }[] }; mutationType: { fields: { name: string }[] } | null } }>(
    token,
    'query AvailableFields { __schema { queryType { fields { name } } mutationType { fields { name } } } }',
  );
  return {
    queries: new Set(data.__schema.queryType.fields.map((f) => f.name)),
    mutations: new Set((data.__schema.mutationType?.fields ?? []).map((f) => f.name)),
  };
}

export const AvailableContext = createContext<Available>({ queries: new Set(), mutations: new Set() });

export const useAvailable = () => useContext(AvailableContext);
