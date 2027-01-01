import { useEffect, useState, type FormEvent } from 'react';
import { loadConfig } from '../auth.ts';
import type { OnSite, SiteChoice } from './api.ts';
import { globe } from './sign.tsx';
import './site.css';
import { addressBefore, NOTES, whatIsShown } from './words.ts';

type What = 'trip' | 'trail';
type Props = {
  what: What;
  of: OnSite;
  busy: boolean;
  /** Gives whether it worked. */
  onShow: (choice: SiteChoice) => Promise<boolean>;
  onTakeOff: () => void;
};

/** In the bar of a trip and of a trail, beside sharing: on a phone there is room for two words. */
export function SiteButton({ isOn, onClick }: { isOn: boolean; onClick: () => void }) {
  return (
    <button type="button" className="btn" aria-label={isOn ? 'On my site' : 'Show on my site'} onClick={onClick}>
      {globe} {isOn ? 'On my site' : 'My site'}
    </button>
  );
}

/** A trip or a trail on the owner's site: what visitors see, its address, and the end of it. */
export function SiteForm({ what, of, busy, onShow, onTakeOff }: Props) {
  const [isChanging, setIsChanging] = useState(false);
  const { site } = of;
  if (site === null) {
    return (
      <>
        <p className="muted">Everyone can see it there, without a link or a login. This is apart from sharing with a link: each can be on alone. Visitors will see:</p>
        <WhatIsShown what={what} />
        <Choices what={what} of={of} busy={busy} action={busy ? 'Putting it on your site…' : 'Show on my site'} onSave={(choice) => void onShow(choice)} />
      </>
    );
  }
  if (isChanging) {
    return (
      <>
        <p className="muted">Saved, it changes on your site at once. The photos this page shows now are then the chosen ones, also those of days that came since. An address it had before leads to the new one.</p>
        <Choices
          what={what}
          of={of}
          busy={busy}
          action={busy ? 'Saving…' : 'Save'}
          onSave={(choice) => void onShow(choice).then((isDone) => isDone && setIsChanging(false))}
          onCancel={() => setIsChanging(false)}
        />
      </>
    );
  }
  return (
    <>
      <p className="muted">Everyone can see it on your site:</p>
      <p className="site-address">
        <a href={site.url} target="_blank" rel="noreferrer">
          {site.url}
        </a>
      </p>
      <p className="muted">
        {site.withNotes ? 'With your texts and notes.' : 'Without your texts and notes.'}
        {site.source !== null && ` Made by ${site.source.name}, ${site.source.url}.`} What you change on this page goes out by itself.
      </p>
      <div className="opts">
        <button type="button" className="btn" disabled={busy} onClick={() => setIsChanging(true)}>
          Change
        </button>
        <button type="button" className="btn danger" disabled={busy} onClick={onTakeOff}>
          Take it off
        </button>
      </div>
      <p className="muted">Taken off, it is gone at once, with its pictures. Its address stays kept for it.</p>
    </>
  );
}

function WhatIsShown({ what }: { what: What }) {
  return (
    <ul className="site-says">
      {whatIsShown(what).map((one) => (
        <li key={one}>{one}</li>
      ))}
    </ul>
  );
}

type ChoicesProps = { what: What; of: OnSite; busy: boolean; action: string; onSave: (choice: SiteChoice) => void; onCancel?: () => void };

function Choices({ what, of: { site, siteSlug, siteSource }, busy, action, onSave, onCancel }: ChoicesProps) {
  const [slug, setSlug] = useState(siteSlug);
  const [withNotes, setWithNotes] = useState(site?.withNotes ?? true);
  const [source, setSource] = useState(siteSource ?? { name: '', url: '' });
  const [host, setHost] = useState('');
  // before it is on the site only the app's settings say where that is
  useEffect(() => {
    if (site === null) void loadConfig().then((config) => setHost(config.siteHost ?? ''), () => undefined);
  }, [site]);
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave({ slug, withNotes, ...(what === 'trail' && { source: { name: source.name.trim(), url: source.url.trim() } }) });
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <label>
        The end of its address
        <input
          value={slug}
          required
          maxLength={80}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          title="Small letters, digits and single hyphens between them"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setSlug(e.target.value)}
        />
        <span className="site-address">
          {addressBefore(site, host)}
          {slug}
        </span>
      </label>
      {what === 'trail' && (
        <>
          <label>
            Who made the trail
            <input value={source.name} required maxLength={120} onChange={(e) => setSource({ ...source, name: e.target.value })} />
          </label>
          <label>
            Their website
            <input type="url" value={source.url} required maxLength={300} pattern="https://.+" title="An address that starts with https://" placeholder="https://" onChange={(e) => setSource({ ...source, url: e.target.value })} />
            <span>The page on your site names them and sends visitors there for files and rules.</span>
          </label>
        </>
      )}
      <fieldset className="trip-parts">
        <label>
          <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} /> {NOTES[what]}
        </label>
      </fieldset>
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {action}
        </button>
        {onCancel !== undefined && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
