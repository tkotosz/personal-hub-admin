import { useState, type FormEvent } from 'react';
import { Says, SiteLink } from '../site/Address.tsx';
import '../site/site.css';
import type { ListHead, ListWords } from './api.ts';
import { LIST_SHOWN } from './words.ts';

type Props = {
  list: ListHead;
  busy: boolean;
  /** Put there just now: visitors get it in a moment. */
  isNew: boolean;
  onSave: (words: ListWords) => void;
};

/** What the list of lakes is called, and whether the owner's site has it. */
export function ListSiteForm({ list, busy, isNew, onSave }: Props) {
  const [title, setTitle] = useState(list.title);
  const [text, setText] = useState(list.text ?? '');
  const [isOnSite, setIsOnSite] = useState(list.isOnSite);
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave({ title: title.trim(), text: text.trim(), isOnSite });
  };
  return (
    <>
      {list.isOnSite && list.siteUrl !== null && (
        <>
          <p className="muted" role="status">{isNew ? 'It is on your site within a minute:' : 'Everyone can see it on your site:'}</p>
          <SiteLink url={list.siteUrl} />
        </>
      )}
      <form className="form" onSubmit={save} inert={busy}>
        <label>
          Title
          <input value={title} required maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Second line
          <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
        </label>
        {!list.isOnSite && list.siteUrl !== null && (
          <div>
            Its address, always the same
            <p className="site-address">{list.siteUrl}</p>
          </div>
        )}
        <fieldset className="trip-parts">
          <label>
            <input type="checkbox" checked={isOnSite} onChange={(e) => setIsOnSite(e.target.checked)} /> Show the list on my site
          </label>
        </fieldset>
        {isOnSite ? (
          <div>
            Everyone can see there, without a login:
            <Says all={LIST_SHOWN} />
          </div>
        ) : (
          list.isOnSite && <p className="muted">Taken off, it is gone at once. The pages of single lakes have switches of their own.</p>
        )}
        <div className="opts">
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </>
  );
}
