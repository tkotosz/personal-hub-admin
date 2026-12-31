import { expect, it } from 'vitest';
import { agentName, makerName } from './makers.ts';

it('names who made something, one it does not know by its own name', () => {
  expect(['OWNER', 'CLAUDE', 'CHATGPT', 'GEMINI', 'MUSE', 'AUTOMATIONS', 'SYSTEM', 'SOMEONE'].map(makerName)).toEqual(['you', 'Claude', 'ChatGPT', 'Gemini', 'Muse', 'an automation', 'the hub', 'someone']);
  expect(agentName('CHATGPT')).toBe('ChatGPT');
});
