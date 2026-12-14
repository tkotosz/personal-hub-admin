import { describe, expect, it } from 'vitest';
import { definitionLines, readConnectAnswer, scopeText, shortScope } from './connections.ts';

describe('a provider sending the browser back', () => {
  it('gives the state, the code and the scopes it granted', () => {
    expect(readConnectAnswer('?state=s1&code=c1&scope=read,activity:read_all')).toEqual({ state: 's1', code: 'c1', scope: 'read,activity:read_all' });
    expect(readConnectAnswer('?state=s1&code=c1')).toEqual({ state: 's1', code: 'c1', scope: null });
  });

  it('says when the owner cancelled, or the provider refused', () => {
    expect(readConnectAnswer('?error=access_denied&state=s1')).toEqual({ error: 'The connect was cancelled at the provider.' });
    expect(readConnectAnswer('?error=server_error')).toEqual({ error: 'The provider answered: server_error' });
    expect(readConnectAnswer('?state=s1')).toEqual({ error: 'The provider sent no code back. Connect again.' });
  });
});

describe('a definition as the owner reads it', () => {
  it('is one line a setting, the empty ones left out', () => {
    expect(definitionLines('{"name":"Strava","kind":"oauth2","pkce":false,"authorize_params":{"approval_prompt":"force"},"account":null,"fields":[]}')).toEqual([
      'name: Strava',
      'kind: oauth2',
      'pkce: false',
      'authorize_params: {"approval_prompt":"force"}',
    ]);
    expect(definitionLines(null)).toEqual([]);
    expect(definitionLines('not JSON')).toEqual(['not JSON']);
  });
});

describe('a scope as Google Cloud shows it', () => {
  it('drops the scheme and host of a scope that is an address, and keeps any other', () => {
    expect(shortScope('https://www.googleapis.com/auth/drive')).toBe('.../auth/drive');
    expect(shortScope('activity:write')).toBe('activity:write');
    expect(scopeText(['https://www.googleapis.com/auth/drive', 'read'])).toEqual({
      text: '.../auth/drive, read',
      title: 'https://www.googleapis.com/auth/drive read',
    });
  });
});
