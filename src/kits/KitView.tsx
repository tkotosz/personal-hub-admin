import { useOver, WithLinks } from '@tkotosz/adventure-kit/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { UserError } from '../api.ts';
import { useKept } from '../explore/useKept.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { showKitOnSite, takeKitOffSite, type KitOnSite } from '../site/api.ts';
import { KitSiteForm, PrivateElsewhere } from '../site/KitSiteForm.tsx';
import { SiteButton } from '../site/SiteForm.tsx';
import { whyNotShown } from '../site/words.ts';
import { Link } from '../ui/Link.tsx';
import { Back, Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { addToKit, deleteKit, getKit, saveKit, type Kit, type KitInput, type KitLineInput, type KitPayload, type WholeKit } from './api.ts';
import { AddThing, ChangeLine } from './LineSheets.tsx';
import { KitEdit } from './KitEdit.tsx';
import { KitPhotos } from './KitPhotos.tsx';
import { aboutSum, inputOf, isSameName, kitPath, lineAbout, lineName, NO_BAG, partsOf, placeNow, sectionsOf, sumOf, sumText, sumWords, toWeigh, withLine, withoutLine, type Part, type Place, type Placed, type Section } from './kits.ts';
import { gramsText } from '../inventory/weights.ts';

type By = 'kind' | 'bag';
/** The form over the page. A line's keeps the kit it was opened from: the kit on the page may be read again meanwhile. */
type Over = { sheet: 'add' | 'site' } | { sheet: 'line'; kit: Kit; place: Place };

/** A kit (`/inventory/kits/<id>`): what it weighs, its photos, its things by kind or by bag (`?by=bag`), for one of its variants (`?for=`). `?edit` changes its frame. */
export function KitView({ token, id, search, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { value: kit, error, reload, keep } = useKept<WholeKit | null>(`kit:${id}`, () => getKit(token, id), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const [chosen, setChosen] = useState<{ by: By; variant: string | null }>({ by: search.get('by') === 'bag' ? 'bag' : 'kind', variant: search.get('for') });
  const [over, open, close, isOpen] = useOver<Over>();
  const [isDeleting, setIsDeleting] = useState(false);
  const isEditing = search.has('edit');
  // what was wrong in a form goes with it, also when Back closed it
  useEffect(() => setError(null), [over, isEditing, setError]);

  const back = <Back to="/inventory/kits" label="Kits" navigate={navigate} />;
  if (kit === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (kit === null) return <>{back}<p className="muted">There is no such kit.</p></>;

  /** `changed`: the kit was changed elsewhere since it was read, and nothing was saved. */
  const save = async (call: () => Promise<KitPayload>): Promise<'saved' | 'changed' | 'failed'> => {
    const result = await run(call);
    if (!succeeded(result) || result?.kit == null) return result?.userErrors.some(({ code }) => code === 'KIT_CHANGED') ? 'changed' : 'failed';
    const saved = result.kit;
    keep(() => saved);
    return 'saved';
  };
  /** Puts what the service says of the kit's place on the owner's site into the page; whether it worked. */
  const putOnSite = async (call: () => Promise<{ kit: KitOnSite | null; userErrors: UserError[] }>): Promise<boolean> => {
    const result = await run(call);
    if (!succeeded(result) || result?.kit == null) return false;
    const { site, siteSlug } = result.kit;
    keep((now) => now && { ...now, site, siteSlug });
    return true;
  };
  /** Saves what a line's form does to the kit it was opened from, or else to the kit as it is now, when that still has the line as it was. */
  const changeLine = async (form: Extract<Over, { sheet: 'line' }>, change: (now: Kit, place: Place) => KitInput): Promise<void> => {
    const { kit: from, place } = form;
    let done = await save(() => saveKit(token, from, change(from, place)));
    if (done === 'changed') {
      const now = await run(() => getKit(token, id));
      if (now === undefined) return;
      keep(() => now);
      const there = now === null ? null : placeNow(now, from, place);
      if (now === null || there === null) return setError(`${lineName(from.groups[place.group].lines[place.line])} was changed or taken out elsewhere in the meantime, so nothing was saved. The page of the kit shows how it is now.`);
      done = await save(() => saveKit(token, now, change(now, there)));
    }
    if (done === 'saved' && isOpen(form)) close();
  };

  if (isEditing) {
    return (
      <KitEdit
        kit={kit}
        token={token}
        busy={busy}
        error={problem ?? error}
        onSessionExpired={onSessionExpired}
        onCancel={() => {
          setError(null);
          navigate(kitPath(id));
        }}
        onSave={async (from, input) => {
          const done = await save(() => saveKit(token, from, input));
          if (done === 'saved') navigate(kitPath(id));
          if (done === 'changed') {
            setError(null);
            await reload();
          }
          return done === 'saved';
        }}
      />
    );
  }

  const variant = kit.variants.includes(chosen.variant ?? '') ? chosen.variant : (kit.variants[0] ?? null);
  const by: By = kit.bags.length === 0 ? 'kind' : chosen.by;
  const look = (next: Partial<typeof chosen>) => {
    const now = { by, variant, ...next };
    setChosen(now);
    const query = new URLSearchParams([...(now.by === 'bag' ? [['by', 'bag']] : []), ...(now.variant === null ? [] : [['for', now.variant]])]);
    history.replaceState(history.state, '', query.size === 0 ? kitPath(id) : `${kitPath(id)}?${query}`);
  };
  const sections = sectionsOf(kit, by, variant);
  const waiting = toWeigh([kit], 'none').length;

  return (
    <>
      {back}
      <PageHead title={kit.name}>
        <SiteButton isOn={kit.site !== null} onClick={() => open({ sheet: 'site' })} />
        <button className="btn" onClick={() => navigate(`${kitPath(id)}?edit`)}>
          Edit
        </button>
        <button className="btn primary" onClick={() => open({ sheet: 'add' })}>
          Add a thing
        </button>
      </PageHead>
      {over === null && <ErrorNote message={problem ?? error} />}
      {kit.text !== null && (
        <p className="prose">
          <WithLinks text={kit.text} />
        </p>
      )}
      {kit.site?.isShown === false && <p className="page-note">It is on your site. {whyNotShown(kit)}</p>}
      {kit.site !== null && <PrivateElsewhere kit={kit} />}
      {kit.variants.length > 1 && <Chips label="For" value={variant} choices={kit.variants.map((name) => ({ value: name, label: name }))} onChange={(next) => look({ variant: next })} />}

      {kit.groups.length === 0 && kit.describes === null && <p className="page-note">Nothing is in it yet.</p>}
      <section className="card kit-total" aria-label="Weight">
        <Total kit={kit} variant={variant} navigate={navigate} />
        {waiting > 0 && (
          <Link className="btn small" to={`/inventory/kits?weigh=${encodeURIComponent(id)}`} navigate={navigate}>
            Put {waiting} on the scale
          </Link>
        )}
        <Facts facts={kit.facts.map(({ name, value }) => [name, value])} />
      </section>

      <KitPhotos kit={kit} token={token} onKit={(now) => keep(() => now)} onSessionExpired={onSessionExpired} />

      {kit.bags.length > 0 && kit.groups.length > 0 && (
        <Chips<By>
          label="Sorted"
          value={by}
          choices={[
            { value: 'kind', label: 'By kind' },
            { value: 'bag', label: 'By bag' },
          ]}
          onChange={(next) => look({ by: next })}
        />
      )}
      {kit.describes === null && <Parts parts={partsOf(by === 'kind' ? kit.groups : kit.bags, variant)} sections={sections} />}
      <div className="kit-sections">
        {sections.map((section, i) => (
          <SectionList key={section.name} id={`part-${i}`} section={section} by={by} kit={kit} onOpen={(place) => open({ sheet: 'line', kit, place })} />
        ))}
      </div>

      <div className="opts">
        <button className="btn danger" onClick={() => {
            setError(null);
            setIsDeleting(true);
          }}>
          Delete the kit
        </button>
      </div>
      {isDeleting && (
        <div className="confirm">
          Delete {kit.name} for good? The things in it stay in the inventory.{kit.site !== null && ' It goes from your site, too.'}
          <button
            className="btn danger"
            disabled={busy}
            onClick={async () => {
              if (succeeded(await run(() => deleteKit(token, id)))) navigate('/inventory/kits');
            }}
          >
            Delete
          </button>
          <button className="btn quiet" onClick={() => setIsDeleting(false)}>
            Keep
          </button>
        </div>
      )}
      {over?.sheet === 'add' && (
        <AddThing
          kit={kit}
          token={token}
          busy={busy}
          error={problem}
          onSessionExpired={onSessionExpired}
          onClose={close}
          onAdd={async (group: string, line: KitLineInput) => (await save(() => addToKit(token, { kitId: id, group, line }))) === 'saved'}
        />
      )}
      {over?.sheet === 'site' && (
        <Sheet title={kit.site === null ? 'Show on my site' : 'On my site'} onClose={close}>
          <KitSiteForm kit={kit} busy={busy} onShow={(slug) => putOnSite(() => showKitOnSite(token, id, slug))} onTakeOff={() => void putOnSite(() => takeKitOffSite(token, id))} navigate={navigate} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.sheet === 'line' && (
        <ChangeLine
          kit={over.kit}
          place={over.place}
          token={token}
          busy={busy}
          error={problem}
          navigate={navigate}
          onSessionExpired={onSessionExpired}
          onClose={close}
          onSave={(group, line) => {
            const isMoved = !isSameName(group, over.kit.groups[over.place.group].name);
            return changeLine(over, (now, place) => withLine(inputOf(now), place, isMoved ? group : now.groups[place.group].name, line));
          }}
          onRemove={() => changeLine(over, (now, place) => withoutLine(inputOf(now), place))}
        />
      )}
    </>
  );
}

/** What is carried, large. A kit that describes an item weighs what that does. */
function Total({ kit, variant, navigate }: { kit: Kit; variant: string | null; navigate: (to: string) => void }) {
  const sum = sumOf(kit.sums, variant);
  return (
    <div>
      <div className="number">{sumText(sum.carriedGrams, sum.carriedNotWeighed)}</div>
      {kit.describes === null ? (
        <div className="muted">{aboutSum(sum)}</div>
      ) : (
        <div className="muted">
          as a whole:{' '}
          <Link className="of" to={`/inventory?item=${encodeURIComponent(kit.describes.id)}`} navigate={navigate}>
            {kit.describes.name}
          </Link>
        </div>
      )}
    </div>
  );
}

/** What weighs the most: a bar for each group or bag. Each leads to its list. */
function Parts({ parts, sections }: { parts: Part[]; sections: Section[] }) {
  if (parts.length < 2 || parts[0].grams === 0) return null;
  return (
    <div className="card kit-parts svc-inventory">
      {parts.map(({ name, grams, notWeighed }) => (
        <button key={name} onClick={() => document.getElementById(`part-${sections.findIndex((s) => s.name === name)}`)?.scrollIntoView({ block: 'start' })}>
          <span>{name}</span>
          <i aria-hidden="true">{grams > 0 && <b style={{ width: `${(grams / parts[0].grams) * 100}%` }} />}</i>
          <small>{sumText(grams, notWeighed)}</small>
        </button>
      ))}
    </div>
  );
}

function SectionList({ id, section, by, kit, onOpen }: { id: string; section: Section; by: By; kit: Kit; onOpen: (place: Place) => void }) {
  const { name, about, lines, sum } = section;
  const words = [sum === null ? '' : sumWords(sum), about].filter((part) => part !== null && part !== '').join(' · ');
  return (
    <section className="kit-section" id={id} aria-label={name}>
      <div className="kit-head">
        <h2>{name}</h2>
        <span className="muted">{words}</span>
      </div>
      <div className="card list">
        {lines.length === 0 && <p className="muted empty">Nothing in it.</p>}
        {lines.map((placed) => (
          <LineRow key={`${placed.place.group}/${placed.place.line}`} placed={placed} where={by === 'kind' ? placed.line.bag : name === NO_BAG || kit.groups.length > 1 ? kit.groups[placed.place.group].name : null} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function LineRow({ placed: { line, place }, where, onOpen }: { placed: Placed; where: string | null; onOpen: (place: Place) => void }) {
  const about = lineAbout(line, where);
  let end: ReactNode = line.weight === null ? 'not weighed' : gramsText(line.weight.grams * line.quantity);
  if (!line.isTaken) end = <Pill tone="warn">no longer have it</Pill>;
  return (
    <button className={line.isTaken ? 'r link' : 'r link is-gone'} onClick={() => onOpen(place)}>
      <span className="t">
        <b>{lineName(line)}</b>
        {about !== '' && <span>{about}</span>}
      </span>
      {line.isWorn && <Pill tone="plain">worn</Pill>}
      {line.isPrivate && <Pill tone="plain">only me</Pill>}
      <span className="end">{end}</span>
    </button>
  );
}
