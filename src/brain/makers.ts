/** An agent with a mind of its own in the brain, by the brain's name for it. */
export type Agent = 'CLAUDE' | 'CHATGPT' | 'GEMINI' | 'MUSE';

/** Whose hand made something in the brain. */
export type Maker = Agent | 'OWNER' | 'AUTOMATIONS' | 'SYSTEM';

export const AGENTS: { value: Agent; label: string }[] = [
  { value: 'CLAUDE', label: 'Claude' },
  { value: 'CHATGPT', label: 'ChatGPT' },
  { value: 'GEMINI', label: 'Gemini' },
  { value: 'MUSE', label: 'Muse' },
];

/** One memory space of the brain: the owner's, or an agent's own. */
export type Mind = Agent | 'OWNER';

/** The mind a memory's id starts with (`claude/<uuid>`); one this app does not know as it is. */
export const mindOf = (memoryId: string): string => memoryId.slice(0, memoryId.indexOf('/')).toUpperCase();

/** The owner's first name as the login gives it. */
export const firstName = (name: string | undefined): string => name?.trim().split(/\s+/)[0] || 'You';

/** Whose mind it is, by name. */
export const mindLabel = (mind: string, owner: string): string => (mind === 'OWNER' ? owner : (AGENTS.find((a) => a.value === mind)?.label ?? mind.toLowerCase()));

export const agentName = (agent: Agent): string => AGENTS.find((a) => a.value === agent)?.label ?? agent;

/** Who made it, inside a sentence: `by you`, `by Claude`; one this app does not know by its own name. */
export function makerName(maker: string): string {
  switch (maker) {
    case 'OWNER':
      return 'you';
    case 'AUTOMATIONS':
      return 'an automation';
    case 'SYSTEM':
      return 'the hub';
    default:
      return AGENTS.find((a) => a.value === maker)?.label ?? maker.toLowerCase();
  }
}
