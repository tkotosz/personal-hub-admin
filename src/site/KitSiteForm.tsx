import { useState, type FormEvent } from 'react';
import type { WholeKit } from '../kits/api.ts';
import { AddressField, Says, SiteLink } from './Address.tsx';
import './site.css';
import { KIT_HIDDEN, KIT_SHOWN, whyNotShown } from './words.ts';

type Props = {
  kit: WholeKit;
  busy: boolean;
  /** Puts it there, or gives it another address; gives whether it worked. */
  onShow: (slug: string) => Promise<boolean>;
  onTakeOff: () => void;
};

/** A kit on the owner's site: what visitors see of it and what never, its address, and the end of it. */
export function KitSiteForm({ kit, busy, onShow, onTakeOff }: Props) {
  const [isChanging, setIsChanging] = useState(false);
  const { site } = kit;
  if (site === null) {
    return (
      <>
        <p className="muted">Everyone can see it there, without a link or a login. Visitors will see:</p>
        <Says all={KIT_SHOWN} />
        <p className="muted">They never see:</p>
        <Says all={KIT_HIDDEN} />
        <AddressForm kit={kit} busy={busy} action={busy ? 'Putting it on your site…' : 'Show on my site'} onSave={(slug) => void onShow(slug)} />
      </>
    );
  }
  if (isChanging) {
    return (
      <>
        <p className="muted">Saved, it changes on your site at once. An address it had before leads to the new one.</p>
        <AddressForm
          kit={kit}
          busy={busy}
          action={busy ? 'Saving…' : 'Save'}
          onSave={(slug) => void onShow(slug).then((isDone) => isDone && setIsChanging(false))}
          onCancel={() => setIsChanging(false)}
        />
      </>
    );
  }
  return (
    <>
      <p className="muted">{site.isShown ? 'Everyone can see it on your site:' : 'This is its address on your site:'}</p>
      <SiteLink url={site.url} />
      <p className="muted">{site.isShown ? 'What you change in the kit or its things goes out by itself.' : whyNotShown(kit)}</p>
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

type AddressFormProps = { kit: WholeKit; busy: boolean; action: string; onSave: (slug: string) => void; onCancel?: () => void };

function AddressForm({ kit: { site, siteSlug }, busy, action, onSave, onCancel }: AddressFormProps) {
  const [slug, setSlug] = useState(siteSlug);
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(slug);
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <AddressField page={site} folder="gear" slug={slug} onChange={setSlug} />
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
