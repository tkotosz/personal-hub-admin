/** An agent with a mind of its own in the brain, by the brain's name for it. */
export type Agent = 'CLAUDE' | 'CHATGPT' | 'GEMINI';

/** Whose hand made something in the brain. */
export type Maker = Agent | 'OWNER' | 'AUTOMATIONS' | 'SYSTEM';

export const AGENTS: { value: Agent; label: string }[] = [
  { value: 'CLAUDE', label: 'Claude' },
  { value: 'CHATGPT', label: 'ChatGPT' },
  { value: 'GEMINI', label: 'Gemini' },
];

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
