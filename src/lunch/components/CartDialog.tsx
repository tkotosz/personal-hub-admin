import { useState } from 'react';
import { Bookmark, Share2, ShoppingBasket } from 'lucide-react';
import { deliveryDays } from '../core/planner.ts';
import { orderSummary } from '../core/planning.ts';
import type { CartLine, Dish, Plan, Preferences } from '../core/types.ts';
import { eligibleDays } from '../core/weeks.ts';
import { cartScriptPath, firefoxUrl, isAndroid, tampermonkeyUrl } from '../cart-script.ts';
import { maxCartLines, shortcutUrl, teletalWeekUrl } from '../cart-shortcut.ts';
import { appName, copyText, shareLink } from '../format.ts';
import { OrderReminder } from './FilterNotes.tsx';

/** On a computer: a bookmark, clicked on Teletál's menu. */
function BookmarkInstructions({ url }: { url: string }) {
  const shortcut = shortcutUrl();
  const [copyStatus, setCopyStatus] = useState('');
  return (
    <>
      <p>A választásaidat egy könyvjelző teszi a Teletál-kosárba. A könyvjelzőt csak egyszer kell elmentened.</p>

      <h3 className="instructions-heading">Egyszeri beállítás</h3>
      {/* React refuses javascript: URLs in href, so the bookmark link gets its address directly.
          Dragging it to the bookmarks bar names the bookmark after the link text. */}
      <a
        ref={link => link?.setAttribute('href', shortcut)}
        className="bookmark-chip"
        title="Húzd a könyvjelzősávra, vagy kattints a másoláshoz"
        onClick={event => {
          event.preventDefault();
          copyText(shortcut).then(ok =>
            setCopyStatus(
              ok ? 'Könyvjelzőkód kimásolva.' : 'A másolás nem sikerült. Számítógépen húzd a gombot a könyvjelzősávra.',
            ),
          );
        }}
      >
        <Bookmark size={16} aria-hidden="true" /> Teletál-kosár
      </a>
      {copyStatus && <p role="status">{copyStatus}</p>}
      <p>Húzd a „Teletál-kosár” gombot a böngésző könyvjelzősávjára.</p>
      <p>
        Ha a könyvjelző egyszer hibát jelez, mentsd el újra ugyanígy: a Tálválogató frissítései néha új könyvjelzőt igényelnek.
      </p>

      <h3 className="instructions-heading">Kosárba helyezés</h3>
      <ol className="instructions">
        <li>
          <p>Nyisd meg a heti étlapot az itt lent található gombbal.</p>
        </li>
        <li>
          <p>
            Amikor az étlap betöltődött, egyszerűen kattints a „Teletál-kosár” könyvjelzőre, hogy automatikusan hozzáadd az
            ételeket a kosárhoz.
          </p>
        </li>
        <li>
          <p>Hagyd jóvá a tételeket. Utána megnyílik a Teletál-kosár, ahol ellenőrizheted és leadhatod a rendelést.</p>
        </li>
      </ol>
      <OrderReminder />
      <a className="button primary wide" href={url} target="_blank" rel="noreferrer">
        <ShoppingBasket size={19} /> Heti étlap megnyitása a Teletálon
      </a>
    </>
  );
}

/** On an Android phone: Firefox with the cart script, because Chrome there cannot run the bookmark. */
function FirefoxInstructions({ url }: { url: string }) {
  return (
    <>
      <p>A választásaidat a Firefox teszi a Teletál-kosárba, a Chrome telefonon erre nem képes.</p>
      <OrderReminder />
      <a className="button primary wide" href={firefoxUrl(url)}>
        <ShoppingBasket size={19} aria-hidden="true" /> Megnyitás Firefoxban
      </a>
      <p>
        Ha a telefon kérdezi, válaszd a Firefoxot. Az étlap betöltése után hagyd jóvá a tételeket: megnyílik a Teletál-kosár,
        ahol ellenőrizheted és leadhatod a rendelést.
      </p>

      <h3 className="instructions-heading">Egyszeri beállítás</h3>
      <ol className="instructions">
        <li>
          <p>
            <a href={firefoxUrl(tampermonkeyUrl)}>Add hozzá a Tampermonkey kiegészítőt a Firefoxhoz.</a> Ha még nincs Firefoxod,
            a Play Áruház nyílik meg: telepítsd, és koppints ide újra.
          </p>
        </li>
        <li>
          <p>
            <a href={firefoxUrl(location.origin + cartScriptPath)}>Telepítsd a kosárszkriptet</a> az „Install” gombbal. Később
            magától frissül.
          </p>
        </li>
        <li>
          <p>
            <a href={firefoxUrl('https://www.teletal.hu/bejelentkezes')}>Jelentkezz be a Teletálra</a> a Firefoxban.
          </p>
        </li>
      </ol>
    </>
  );
}

function CartInstructions({ plan, lines }: { plan: Plan; lines: CartLine[] }) {
  const url = teletalWeekUrl(plan, lines);
  const [shareStatus, setShareStatus] = useState('');
  return (
    <>
      {isAndroid() ? <FirefoxInstructions url={url} /> : <BookmarkInstructions url={url} />}

      <h3 className="instructions-heading">Rendelés másik eszközön</h3>
      <p>
        A heti terved a többi eszközödön is ott van a Tálválogatóban. Ha ott nem vagy bejelentkezve, küldd el magadnak a heti
        étlap linkjét: a választásaidat is viszi.
      </p>
      <button
        type="button"
        className="button secondary wide"
        onClick={() =>
          shareLink(`${appName}: ${weekNumber(plan.week)}. heti rendelés`, url).then(result =>
            setShareStatus(shareMessages[result]),
          )
        }
      >
        <Share2 size={19} aria-hidden="true" /> Link küldése
      </button>
      {shareStatus && <p role="status">{shareStatus}</p>}
    </>
  );
}

const shareMessages = {
  shared: '',
  cancelled: '',
  copied: 'Link kimásolva. Illeszd be egy üzenetbe, és nyisd meg a másik eszközön.',
  failed: 'A link küldése nem sikerült. Nyisd meg a heti étlapot, és a címsorból másold ki a linket.',
};

const weekNumber = (week: string) => Number(week.split('-W')[1]);

/** Explains how to send the week's orderable picks to the Teletál cart. */
export function CartDialogContent({
  plan,
  catalog,
  preferences,
}: {
  plan: Plan;
  /** The week's dishes as last published. */
  catalog: Dish[];
  preferences: Preferences;
}) {
  // The bookmark reads Teletál's cart afterwards and reports anything that did not arrive.
  const { lines, issues } = orderSummary(plan, eligibleDays(plan.week, new Date(), deliveryDays(catalog)), catalog, preferences);
  if (!lines.length) return <p role="status">A választásaid közül jelenleg egyik sem küldhető a kosárba.</p>;
  if (lines.length > maxCartLines) {
    return (
      <p role="status">
        Egyszerre legfeljebb {maxCartLines} különböző tétel küldhető a kosárba, ez a terv {lines.length} tételt tartalmaz. Hagyj
        ki néhány fogást vagy napot.
      </p>
    );
  }
  return (
    <>
      {Object.keys(issues).length > 0 && (
        <p role="status">A kosárba csak a rendelhető és a beállításaidnak megfelelő tételek kerülnek.</p>
      )}
      <CartInstructions plan={plan} lines={lines} />
    </>
  );
}
