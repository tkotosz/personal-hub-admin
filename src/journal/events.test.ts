import { describe, expect, it } from 'vitest';
import { BOOKKEEPING, filterOf } from './api.ts';
import { ACTORS, actorName, eventName, route, signOf } from './events.ts';

describe('the journal', () => {
  it('writes an event type as words', () => {
    expect(eventName('notifier.notification.failed')).toBe('Notification failed');
    expect(eventName('files.searchDocument.updated')).toBe('Search document updated');
    expect(eventName('admin-mcp.tool.called')).toBe('Tool called');
  });

  it('says who sent an event and to whom', () => {
    expect(route('bills', ['automations', 'notifier'])).toBe('bills → automations, notifier');
    expect(route('bills', [])).toBe('bills');
  });

  it('knows the sign of a service with pages, whatever the platform calls it', () => {
    expect(signOf('notifier')).toBe('notifications');
    expect(signOf('mail')).toBe('mail');
    expect(signOf('admin-mcp')).toBeNull();
  });

  it('hides bookkeeping from the events only: a failed run is among the failures', () => {
    expect(filterOf('events', null, null)).toEqual({ exceptTypes: BOOKKEEPING });
    expect(filterOf('failures', 'automations', null)).toEqual({ sources: ['automations'], outcome: 'FAILED' });
    expect(filterOf('everything', null, null)).toEqual({});
    expect(filterOf('everything', null, 'claude')).toEqual({ actors: ['claude'] });
  });

  it('says who did it, an agent it never heard of by its own name', () => {
    expect([...ACTORS, 'someone'].map(actorName)).toEqual(['You', 'Claude', 'ChatGPT', 'Gemini', 'Muse', 'A rule', 'The system', 'Someone']);
  });
});
