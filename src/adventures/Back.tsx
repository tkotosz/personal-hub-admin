import { ICONS } from '@tkotosz/adventure-kit/ui';

export const ADVENTURES = '/adventures';

/** From a trip or a trail to the list of them: a step back when it was opened from there, so the list is where it was. */
export function BackToAdventures({ navigate }: { navigate: (to: string) => void }) {
  return (
    <a
      href={ADVENTURES}
      className="trip-back"
      onClick={(e) => {
        e.preventDefault();
        if (history.state?.from === ADVENTURES) history.back();
        else navigate(ADVENTURES);
      }}
    >
      {ICONS.back} Adventures
    </a>
  );
}
