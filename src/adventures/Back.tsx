import { ICONS } from '@tkotosz/adventure-kit/ui';

export const ADVENTURES = '/adventures';

/** From a page outside the shell to the one it belongs to: a step back when it was opened from there, so that page is where it was. */
export function BackTo({ to, label, navigate }: { to: string; label: string; navigate: (to: string) => void }) {
  return (
    <a
      href={to}
      className="trip-back"
      onClick={(e) => {
        e.preventDefault();
        if (history.state?.from === to) history.back();
        else navigate(to);
      }}
    >
      {ICONS.back} {label}
    </a>
  );
}

/** From a trip or a trail to the list of them. */
export const BackToAdventures = ({ navigate }: { navigate: (to: string) => void }) => <BackTo to={ADVENTURES} label="Adventures" navigate={navigate} />;
