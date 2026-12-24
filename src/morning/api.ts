import { graphql } from '../api.ts';
import type { Choice, Edition, Story } from './edition.ts';

const STORY = 'id day section title summary source url publishedAt papers { source title url } choice';

/** An edition, null while it is not made; the days that have one; and what is saved to read later, of every edition. */
export type Morning = { syncEdition: Edition | null; syncEditionDays: string[]; syncSavedStories: Story[] };

export function loadMorning(token: string, day: string): Promise<Morning> {
  return graphql<Morning>(
    token,
    `query MorningEdition($day: String!) {
      syncEdition(day: $day) { day stories { ${STORY} } sections { section found shown } }
      syncEditionDays
      syncSavedStories { ${STORY} }
    }`,
    { day },
  );
}

/** Keeps what was done with a story, the same on every device; null takes it back. */
export async function chooseStory(token: string, id: string, choice: Choice | null): Promise<void> {
  const { chooseSyncStory } = await graphql<{ chooseSyncStory: { userErrors: { message: string }[] } }>(
    token,
    'mutation ChooseSyncStory($input: ChooseSyncStoryInput!) { chooseSyncStory(input: $input) { userErrors { message } } }',
    { input: { id, choice } },
  );
  if (chooseSyncStory.userErrors.length > 0) throw new Error(chooseSyncStory.userErrors[0].message);
}
