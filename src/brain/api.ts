import { graphql, type UserError } from '../api.ts';
import type { Agent, Maker } from './makers.ts';

/** What guides the agents (the brain service): rules, read at every start, and skills, read before their work. */
export type GuidanceRole = 'RULE' | 'SKILL';

export type GuidanceText = {
  name: string;
  appliesWhen: string | null;
  why: string | null;
  text: string | null;
  /** Names exactly this text: an approval gives it back. */
  digest: string;
};

export type Guidance = {
  memoryId: string;
  role: GuidanceRole;
  /** Whether it says something the owner has not approved. */
  waits: boolean;
  /** What the memory says now, approved or not. */
  current: GuidanceText;
  /** What the owner approved: the only text the agents follow. */
  inForce: GuidanceText | null;
  askedBy: Maker;
  askedAt: string;
  approvedAt: string | null;
};

const TEXT = '{ name appliesWhen why text digest }';
const GUIDANCE = `memoryId role waits current ${TEXT} inForce ${TEXT} askedBy askedAt approvedAt`;
const ERRORS = 'userErrors { path code message }';

export async function loadGuidance(token: string): Promise<Guidance[]> {
  return (await graphql<{ brainGuidance: Guidance[] }>(token, `query BrainGuidance { brainGuidance { ${GUIDANCE} } }`)).brainGuidance;
}

/** Puts the text with this digest in force: refused when the memory says something else by now. */
export async function approveGuidance(token: string, memoryId: string, digest: string): Promise<{ guidance: Guidance | null; userErrors: UserError[] }> {
  return (
    await graphql<{ approveBrainGuidance: { guidance: Guidance | null; userErrors: UserError[] } }>(
      token,
      `mutation ApproveBrainGuidance($input: ApproveBrainGuidanceInput!) { approveBrainGuidance(input: $input) { guidance { ${GUIDANCE} } ${ERRORS} } }`,
      { input: { memoryId, digest } },
    )
  ).approveBrainGuidance;
}

/** Takes it out of force, or refuses one that waits; the memory itself stays. */
export async function removeGuidance(token: string, memoryId: string): Promise<{ userErrors: UserError[] }> {
  return (
    await graphql<{ removeBrainGuidance: { userErrors: UserError[] } }>(
      token,
      `mutation RemoveBrainGuidance($input: RemoveBrainGuidanceInput!) { removeBrainGuidance(input: $input) { memoryId ${ERRORS} } }`,
      { input: { memoryId } },
    )
  ).removeBrainGuidance;
}

/**
 * Refuses a change of guidance in force: the memory says again what the owner approved, so nothing waits.
 * It is an ordinary change of the memory (undone like any other); what is in force never stops being so.
 */
export async function keepGuidance(token: string, { memoryId, role, current, inForce }: Guidance): Promise<{ userErrors: UserError[] }> {
  if (inForce === null) throw new Error('Nothing of it is in force');
  // Saving leaves out what is not given, so a field the change added is emptied on its own.
  const added = (['why', 'appliesWhen'] as const).filter((field) => inForce[field] === null && current[field] !== null);
  if (added.length > 0) {
    const { changeBrainMemory } = await graphql<{ changeBrainMemory: { userErrors: UserError[] } }>(
      token,
      `mutation EmptyGuidanceFields($input: ChangeBrainMemoryInput!) { changeBrainMemory(input: $input) { ${ERRORS} } }`,
      { input: { memoryId, ...Object.fromEntries(added.map((field) => [field, null])) } },
    );
    if (changeBrainMemory.userErrors.length > 0) return changeBrainMemory;
  }
  const { name, appliesWhen, why, text } = inForce;
  const given = Object.fromEntries(Object.entries({ name, appliesWhen, why, text }).filter(([, value]) => value !== null));
  const { saveBrainGuidance: saved } = await graphql<{ saveBrainGuidance: { guidance: { waits: boolean } | null; userErrors: UserError[] } }>(
    token,
    `mutation SaveBrainGuidance($input: SaveBrainGuidanceInput!) { saveBrainGuidance(input: $input) { guidance { waits } ${ERRORS} } }`,
    { input: { memoryId, role, ...given } },
  );
  if (saved.userErrors.length === 0 && saved.guidance?.waits === true) {
    return { userErrors: [{ path: null, code: 'STILL_WAITS', message: 'The change could not be taken back whole. What you approved is still in force.' }] };
  }
  return saved;
}

/** A vote on a memory; `countsNow` is what is left of its points, as votes lose weight with time. */
export type Vote = {
  kind: 'VOTE' | 'STARTING' | 'OPENED';
  points: number;
  countsNow: number;
  by: Maker;
  reason: string | null;
  at: string;
};

export type CoreMemory = {
  memoryId: string;
  kind: string;
  title: string;
  appliesWhen: string | null;
  text: string | null;
  /** Whether the memory says more than what is shown. */
  isCut: boolean;
  score: number;
  /** The newest first. */
  votes: Vote[];
};

/** What an agent knows at the start of every conversation: the memories with the most votes, of those it may read, that fit. */
export type Core = { memories: CoreMemory[]; next: CoreMemory[]; length: number; longest: number };

const CORE_MEMORY = '{ memoryId kind title appliesWhen text isCut score votes { kind points countsNow by reason at } }';

export async function loadCore(token: string, of: Agent): Promise<Core> {
  return (await graphql<{ brainCore: Core }>(token, `query BrainCore($of: BrainMind) { brainCore(mind: $of) { memories ${CORE_MEMORY} next ${CORE_MEMORY} length longest } }`, { of })).brainCore;
}

export type CountedVote = { memoryId: string; score: number; inCore: boolean };

/** The owner's vote; a second one on the same day replaces the first. */
export async function voteOnMemory(token: string, memoryId: string, up: boolean, reason: string): Promise<{ counted: CountedVote[]; userErrors: UserError[] }> {
  const words = reason.trim();
  return (
    await graphql<{ voteOnBrainMemories: { counted: CountedVote[]; userErrors: UserError[] } }>(
      token,
      `mutation VoteOnBrainMemories($input: VoteOnBrainMemoriesInput!) { voteOnBrainMemories(input: $input) { counted { memoryId score inCore } ${ERRORS} } }`,
      { input: { votes: [{ memoryId, up, ...(words === '' ? {} : { reason: words }) }] } },
    )
  ).voteOnBrainMemories;
}

/** `2.4`, `+3`, `−1`: a score or a vote's points, to one decimal; one too small to show is `0`. */
export function points(value: number, signed = false): string {
  const rounded = Math.round(value * 10) / 10;
  const size = String(Math.abs(rounded));
  if (rounded < 0) return `\u2212${size}`;
  return signed && rounded > 0 ? `+${size}` : size;
}

/** Everything an approval covers, as lines: nothing an agent would follow is left out. */
export function guidanceLines(text: GuidanceText): string[] {
  const head = [`Name: ${text.name}`, `When: ${text.appliesWhen ?? '(not given)'}`, `Why: ${text.why ?? '(not given)'}`, ''];
  return [...head.join('\n').split('\n'), ...(text.text ?? '(no text)').split('\n')];
}

export type DiffLine = { kind: 'same' | 'added' | 'removed'; text: string };

/** Past this many compared pairs of lines, the changed part is shown whole: removed, then added. */
const MOST_PAIRS = 4_000_000;

/** What changed between two texts, line by line (the longest common lines stay). */
export function diffLines(before: string[], after: string[]): DiffLine[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  const a = before.slice(start, before.length - end);
  const b = after.slice(start, after.length - end);
  const line = (kind: DiffLine['kind']) => (text: string): DiffLine => ({ kind, text });
  const changed: DiffLine[] = [];
  if (a.length * b.length > MOST_PAIRS) {
    changed.push(...a.map(line('removed')), ...b.map(line('added')));
  } else {
    // common[i][j]: the most lines a from i and b from j have in common
    const common = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        changed.push({ kind: 'same', text: a[i] });
        i++;
        j++;
      } else if (j === b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) changed.push({ kind: 'removed', text: a[i++] });
      else changed.push({ kind: 'added', text: b[j++] });
    }
  }
  return [...before.slice(0, start).map(line('same')), ...changed, ...after.slice(after.length - end).map(line('same'))];
}

/** A run of a diff's lines; `folded`: far from any change, so shown only when asked for. */
export type DiffPart = { folded: boolean; lines: DiffLine[] };

/** The diff with its long unchanged stretches folded, `around` lines kept next to each change. */
export function foldDiff(lines: DiffLine[], around = 3): DiffPart[] {
  const near = lines.map(() => false);
  lines.forEach((line, i) => {
    if (line.kind !== 'same') near.fill(true, Math.max(0, i - around), i + around + 1);
  });
  const parts: DiffPart[] = [];
  lines.forEach((line, i) => {
    const last = parts.at(-1);
    if (last !== undefined && last.folded === !near[i]) last.lines.push(line);
    else parts.push({ folded: !near[i], lines: [line] });
  });
  // A line or two are quicker read than opened.
  return parts.map((part) => (part.lines.length < 3 ? { ...part, folded: false } : part));
}
