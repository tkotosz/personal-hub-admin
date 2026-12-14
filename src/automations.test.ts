// Unit tests of the automations screen's pure pieces: the rule document as YAML and back, where a
// user error points, what starts a rule.
import { describe, expect, it } from 'vitest';
import { documentToYaml, errorPlace, NEW_RULE_YAML, parseYamlMap, triggerText } from './automations.ts';

// The automations service's own example rule (personal-hub-automations docs/story-highlight.yaml),
// as the service stores it: JSON, keys in the order written.
const STORY_HIGHLIGHT = `trigger:
  event: activities.activity.imported
steps:
  - id: activity
    call: activities_get
    inputs: { id: "{{ trigger.data.id }}" }
  - id: recent
    check:
      - { value: "{{ steps.activity.activity.startedAt }}", within: 48h }
  - id: done
    wait:
      - event: wornways.video.rendered
        match: { data.jobId: "{{ steps.render.renderVideo.render.id }}" }
    timeout: 6h
  - id: ready
    if: { value: "{{ steps.done.type }}", equals: wornways.video.rendered }
    notify:
      title: Highlight ready
      text: "{{ steps.activity.activity.name }}: a long text that goes on past eighty characters, and is never folded"
      link: "/videos?video={{ steps.done.data.id }}"
  - id: delete
    call: wornways_delete_video
    inputs: { id: "{{ steps.done.data.id }}" }
    allowDestructive: true
    acceptErrors: [NOT_FOUND]
`;

const parsed = (text: string) => {
  const result = parseYamlMap(text);
  if (!result.ok) throw new Error(result.message);
  return result.value;
};

describe('the rule document as YAML', () => {
  it('reads YAML into the JSON the API takes, keys in the order written', () => {
    const document = parsed(STORY_HIGHLIGHT);
    expect(Object.keys(document)).toEqual(['trigger', 'steps']);
    const steps = document.steps as Record<string, unknown>[];
    expect(steps.map((step) => Object.keys(step))).toEqual([
      ['id', 'call', 'inputs'],
      ['id', 'check'],
      ['id', 'wait', 'timeout'],
      ['id', 'if', 'notify'],
      ['id', 'call', 'inputs', 'allowDestructive', 'acceptErrors'],
    ]);
    expect(steps[1]).toEqual({ id: 'recent', check: [{ value: '{{ steps.activity.activity.startedAt }}', within: '48h' }] });
    expect(steps[2]!.wait).toEqual([{ event: 'wornways.video.rendered', match: { 'data.jobId': '{{ steps.render.renderVideo.render.id }}' } }]);
    expect(steps[4]!.allowDestructive).toBe(true);
  });

  it('keeps times, days and durations as text (YAML 1.2)', () => {
    expect(parsed('at: 06:30\nday: 2026-12-15\nwithin: 48h\nevery: day')).toEqual({ at: '06:30', day: '2026-12-15', within: '48h', every: 'day' });
  });

  it('writes a stored document as YAML that reads back the same, keys in the same order', () => {
    const document = parsed(STORY_HIGHLIGHT);
    const yaml = documentToYaml(document);
    expect(yaml.startsWith('trigger:\n  event: activities.activity.imported\nsteps:\n  - id: activity\n    call: activities_get\n')).toBe(true);
    const again = parsed(yaml);
    expect(again).toEqual(document);
    expect(JSON.stringify(again)).toBe(JSON.stringify(document));
    // long texts stay on one line
    expect(yaml).toContain('a long text that goes on past eighty characters, and is never folded');
    expect(yaml.split('\n').filter((line) => line.includes('never folded'))).toHaveLength(1);
  });

  it('takes JSON too (for the run inputs)', () => {
    expect(parsed('{ "id": "a1", "maxPoints": 2 }')).toEqual({ id: 'a1', maxPoints: 2 });
  });

  it('says what is wrong instead of sending it', () => {
    const broken = parseYamlMap('trigger:\n  event: x\n steps: [');
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.message).toMatch(/line/);
    expect(parseYamlMap('a: 1\na: 2').ok).toBe(false);
    expect(parseYamlMap('')).toEqual({ ok: false, message: 'It must be a map of names to values.' });
    expect(parseYamlMap('- a\n- b').ok).toBe(false);
    expect(parseYamlMap('just text').ok).toBe(false);
  });

  it('starts a new rule from one that reads', () => {
    expect(parsed(NEW_RULE_YAML)).toEqual({ trigger: { manual: {} }, steps: [{ id: 'hello', notify: { title: 'Hello', text: 'A rule run by hand' } }] });
  });
});

describe('where a user error points', () => {
  it('leaves out the mutation input and the document', () => {
    expect(errorPlace(['input', 'document', 'steps', '2', 'inputs', 'id'])).toBe('steps[2].inputs.id');
    expect(errorPlace(['input', 'steps', '0', 'call'])).toBe('steps[0].call');
    expect(errorPlace(['input', 'trigger', 'schedule'])).toBe('trigger.schedule');
    expect(errorPlace(['input', 'name'])).toBe('name');
    expect(errorPlace(['id'])).toBe('id');
  });
  it('quotes a name that is not a plain word', () => {
    expect(errorPlace(['input', 'steps', '5', 'wait', '0', 'match', 'data.jobId'])).toBe('steps[5].wait[0].match["data.jobId"]');
  });
  it('has no place for the whole input or no path', () => {
    expect(errorPlace(['input'])).toBe('');
    expect(errorPlace([])).toBe('');
    expect(errorPlace(null)).toBe('');
    expect(errorPlace(['input', 'document'])).toBe('document');
  });
});

describe('what starts a rule', () => {
  it('in words', () => {
    expect(triggerText({ triggerKind: 'EVENT', triggerEvent: 'activities.activity.imported', document: {} })).toBe('on activities.activity.imported');
    expect(triggerText({ triggerKind: 'MANUAL', triggerEvent: null, document: {} })).toBe('by hand only');
    expect(triggerText({ triggerKind: 'SCHEDULE', triggerEvent: null, document: { trigger: { schedule: { every: 'day', at: '06:30' } } } })).toBe('every day at 06:30');
    expect(triggerText({ triggerKind: 'SCHEDULE', triggerEvent: null, document: null })).toBe('on a schedule');
  });
});
