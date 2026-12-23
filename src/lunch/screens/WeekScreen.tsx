import { CalendarDays, Check, ChevronDown, SlidersHorizontal, Soup, Utensils } from 'lucide-react';
import { activeFilters } from '../core/filters.ts';
import type { MenuSource } from '../api.ts';
import type { PlannerAction, PlannerView } from '../core/planner.ts';
import type { Preferences, PublishedWeek } from '../core/types.ts';
import { weekOptionLabel } from '../core/weeks.ts';
import { DayChoices } from '../components/DayChoices.tsx';
import { sinceLabel } from '../format.ts';
import { useMediaQuery } from '../useMediaQuery.ts';

/** Step 1: choose the delivery week and its days. The step bar's Tovább button submits this form. */
export function WeekScreen({
  view,
  weeks,
  source,
  dispatch,
  preferences,
  onOpenSettings,
}: {
  view: PlannerView;
  weeks: PublishedWeek[];
  source: MenuSource;
  dispatch(action: PlannerAction): void;
  preferences: Preferences;
  onOpenSettings(): void;
}) {
  const { week, availableDays, selectedDays, eligible } = view;
  // Measured: full month names fit the selector from about 420px; phones get short ones.
  const wide = useMediaQuery('(min-width: 480px)');
  const selectWeek = (value: string) => {
    const chosen = weeks.find(({ key }) => key === value);
    if (chosen) dispatch({ type: 'chooseWeek', week: chosen.key });
  };
  return (
    <main className="setup">
      <div className="setup-grid">
        <section className="welcome">
          <div className="welcome-copy">
            <h1>Tervezd meg a heti menüdet!</h1>
            <p>
              Napról napra válassz egy Teletál-menüt, vagy állítsd össze a sajátodat fogásonként – a végén egyben a kosárba
              teheted.
            </p>
          </div>
          <div className="deck-art" aria-hidden="true">
            <div className="art-card art-card-left">
              <Soup size={40} strokeWidth={1.4} />
            </div>
            <div className="art-card art-card-right">
              <CalendarDays size={42} strokeWidth={1.4} />
            </div>
            <div className="art-card art-card-front">
              <span className="art-plate">
                <Utensils size={44} strokeWidth={1.55} />
              </span>
              <span className="art-lines">
                <i />
                <i />
              </span>
              <span className="art-check">
                <Check size={23} strokeWidth={2.5} />
              </span>
            </div>
          </div>
        </section>
        <form
          id="week-selection"
          className="settings-card week-card"
          onSubmit={event => {
            event.preventDefault();
            if (eligible.length) dispatch({ type: 'navigate', step: 'meals' });
          }}
        >
          <div className="settings-heading">
            <span className="section-icon">
              <CalendarDays size={21} />
            </span>
            <h2>{week ? 'Hét kiválasztása' : 'A hét étlapja'}</h2>
          </div>
          {week && (
            <>
              <label htmlFor="week">Kiszállítás hete</label>
              <div className="select-wrap">
                <CalendarDays size={18} aria-hidden="true" />
                <select id="week" value={week} onChange={event => selectWeek(event.target.value)}>
                  {weeks.map(({ key }) => (
                    <option key={key} value={key}>
                      {weekOptionLabel(key, wide ? 'long' : 'short')}
                    </option>
                  ))}
                </select>
                <ChevronDown size={18} aria-hidden="true" />
              </div>
              <DayChoices
                label="Rendelési napok"
                selected={selectedDays}
                available={availableDays}
                onChange={days => dispatch({ type: 'setWeekDays', days })}
              />
              <FilterSummary preferences={preferences} onOpenSettings={onOpenSettings} />
              {!eligible.length && (
                <p role="status">
                  {availableDays.length ? 'Válassz legalább egy rendelhető napot.' : 'Erre a hétre már nem rendelhetsz.'}
                </p>
              )}
            </>
          )}
          <MenuStatus source={source} none={!week} />
        </form>
      </div>
      <p className="unofficial-notice">
        Nem hivatalos alkalmazás, nem áll kapcsolatban a <span>Teletál Ételfutár Kft.-vel</span>. Az étlap a Teletál tulajdona.
      </p>
    </main>
  );
}

/** When the hub last had the menus from Teletál, and what is wrong when it does not get them. */
function MenuStatus({ source: { enabled, status }, none }: { source: MenuSource; none: boolean }) {
  const updated = status.lastSuccessAt && `Étlap frissítve: ${sinceLabel(status.lastSuccessAt)}.`;
  const problem = !enabled
    ? 'Az étlap letöltése ki van kapcsolva a hubban (Sources → teletal).'
    : status.failingSince && 'Az étlapot most nem sikerül letölteni a Teletáltól.';
  return (
    <p className="menu-updated" role={none || problem ? 'status' : undefined}>
      {none && (status.lastSuccessAt ? 'Most nincs olyan hét, amelyre rendelhetsz. ' : enabled ? 'Az étlap még nem érkezett meg. ' : '')}
      {[problem, updated].filter(Boolean).join(' ')}
    </p>
  );
}

/** The filters the settings turn on, so a first-time user finds the settings and a returning one sees what applies. */
function FilterSummary({ preferences, onOpenSettings }: { preferences: Preferences; onOpenSettings(): void }) {
  const filters = activeFilters(preferences);
  return (
    <div className="filter-summary">
      <SlidersHorizontal size={18} aria-hidden="true" />
      <p>
        {filters.length ? (
          <>
            <b>Szűrők:</b> {filters.join('; ')}.
          </>
        ) : (
          'Heti költségkeretet adhatsz meg, és Teletál-kódokat zárhatsz ki.'
        )}
      </p>
      <button type="button" className="text-button" onClick={onOpenSettings}>
        {filters.length ? 'Módosítás' : 'Beállítás'}
      </button>
    </div>
  );
}
