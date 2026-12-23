import { useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { loadDetails, loadMenu } from './api.ts';
import {
  dishesWithoutDetails,
  initialPlanner,
  plannerView,
  reducePlanner,
  withPlannedDetails,
  type PlannerAction,
  type PlannerContext,
} from './core/planner.ts';
import { withDetails } from './core/planning.ts';
import { upcomingWeeks } from './core/weeks.ts';
import { CartDialogContent } from './components/CartDialog.tsx';
import { Header } from './components/Header.tsx';
import { Modal } from './components/Modal.tsx';
import { PreferencesForm } from './components/PreferencesForm.tsx';
import { StepBar, StepProgress, type DayAction } from './components/Steps.tsx';
import { MealsScreen } from './screens/MealsScreen.tsx';
import { OverviewScreen } from './screens/OverviewScreen.tsx';
import { WeekScreen } from './screens/WeekScreen.tsx';
import { loadStart, planStore, savePreferences, type Start } from './store.ts';
import { DetailsContext, useDetails, useWantedPlan } from './useDetails.ts';
import { useMenu } from './useMenu.ts';

type Dialog = 'preferences' | 'resetPlan' | 'cart';

/** Sends something to the hub with the token of the moment; an expired session goes to the shell first. */
export type AskHub = <T>(ask: (token: string) => Promise<T>) => Promise<T>;

/** The planning flow over the weeks the hub has a menu for. `askHub` stays the same function while the page is open. */
export function Planner({
  start,
  askHub,
  onClose,
  onNotice,
}: {
  start: Start;
  askHub: AskHub;
  onClose(): void;
  onNotice(message: string): void;
}) {
  const [state, setPlanner] = useState(() => initialPlanner(start.plans, start.preferences));
  const [{ weeks: published, source }, setPublished] = useState<Pick<Start, 'weeks' | 'source'>>(start);
  const [calendarNow, setCalendarNow] = useState(() => new Date());
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const weeks = upcomingWeeks(published, calendarNow);
  // The catalog depends on the active week, which does not depend on the catalog.
  const { week } = plannerView(state, { weeks, catalog: null, now: calendarNow });
  const menu = useMenu(week, source.status.lastSuccessAt, ofWeek => askHub(token => loadMenu(token, ofWeek)));
  const { dishes } = menu;
  const details = useDetails(week, (ofWeek, id) => askHub(token => loadDetails(token, ofWeek, id)));
  const { detailsOf } = details;
  const planner = useMemo(() => withPlannedDetails(state, detailsOf), [state, detailsOf]);
  const catalog = useMemo(
    () =>
      dishes?.map(dish => {
        const loaded = detailsOf(week, dish.id);
        return loaded ? withDetails(dish, loaded) : dish;
      }) ?? null,
    [dishes, week, detailsOf],
  );
  const view = plannerView(planner, { weeks, catalog, now: calendarNow });
  const { step, preferences } = planner;
  const { day, eligible, availableDays, order } = view;
  const showPicker = step === 'meals' && day !== undefined && catalog !== null;
  const closeDialog = () => setDialog(null);
  useWantedPlan(details.context, dishesWithoutDetails(view.plan));

  function dispatch(action: PlannerAction) {
    const now = new Date();
    const context: PlannerContext = { weeks: upcomingWeeks(published, now), catalog, now };
    setCalendarNow(now);
    setPlanner(current => reducePlanner(current, action, context));
  }

  useEffect(() => {
    const update = () => setCalendarNow(new Date());
    const timer = setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);

  const [store] = useState(() => planStore(start, (key, document) => askHub(token => savePreferences(token, key, document))));
  const { plans } = state;
  const saved = useRef({ plans, preferences });
  useEffect(() => {
    saved.current = { plans, preferences };
    store.save(saved.current, () => onNotice('A mentés nem sikerült. A következő változtatásnál újra próbáljuk.'));
  }, [store, plans, preferences, onNotice]);

  // Leaving the page or the app saves what still waits; coming back brings what another device saved, and newer menus.
  useEffect(() => {
    let open = true;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') return store.flush();
      store.refresh(() => askHub(loadStart), () => saved.current).then(
        fresh => {
          if (!open) return;
          setPublished(fresh);
          setPlanner(current => ({ ...current, plans: { ...current.plans, ...fresh.plans }, preferences: fresh.preferences ?? current.preferences }));
        },
        // Out of reach for the moment: what is on the screen stays.
        () => undefined,
      );
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      open = false;
      document.removeEventListener('visibilitychange', onVisibility);
      store.flush();
    };
  }, [store, askHub]);

  const pickerDay = step === 'meals' ? day : null;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, week, pickerDay]);

  const customStage = showPicker && !view.dayDone ? view.custom?.stage : undefined;
  // A row's deck or list is open: the stage is the row's index.
  const inCourseDeck = typeof customStage === 'number';
  const canReset = view.hasSavedProgress;
  const dayAction: DayAction | null = !showPicker
    ? step !== 'meals' && canReset
      ? { label: 'Újrakezdés', onClick: () => setDialog('resetPlan') }
      : null
    : view.dayDone
      ? { label: 'Nap szerkesztése', onClick: () => dispatch({ type: 'openDay', day, edit: true }) }
      : inCourseDeck
        ? { label: 'Nem kérek', onClick: () => dispatch({ type: 'clearCourse', day }) }
        : null;

  // The meal picker moves through the days in calendar order; a row's deck or list, or an idea, returns to the tray first.
  const { previousDay, nextDay } = view;
  const mealsNext =
    nextDay !== undefined
      ? { label: 'Következő nap', go: () => dispatch({ type: 'openDay', day: nextDay }) }
      : { label: 'Áttekintés', go: () => dispatch({ type: 'navigate', step: 'overview' }) };
  const mealsBack =
    customStage !== undefined && customStage !== 'overview'
      ? { label: 'Vissza', go: backInCustomDay }
      : previousDay !== undefined
        ? { label: 'Előző nap', go: () => dispatch({ type: 'openDay', day: previousDay }) }
        : { label: 'Vissza', go: () => dispatch({ type: 'navigate', step: 'week' }) };

  function backInCustomDay() {
    if (customStage === 'generated') return dispatch({ type: 'cancelGenerated', day: day! });
    dispatch({ type: 'openStage', day: day!, stage: 'overview' });
  }

  const screens = (
    <>
      <Header onClose={onClose}>
        <button type="button" className="quiet-button" aria-label="Beállítások" onClick={() => setDialog('preferences')}>
          <SlidersHorizontal size={17} />
          <span>Beállítások</span>
        </button>
      </Header>
      <StepProgress step={step} onNavigate={target => dispatch({ type: 'navigate', step: target })} />
      {step === 'week' ? (
        <WeekScreen
          view={view}
          weeks={weeks}
          source={source}
          dispatch={dispatch}
          preferences={preferences}
          onOpenSettings={() => setDialog('preferences')}
        />
      ) : order ? (
        <OverviewScreen
          view={view}
          preferences={preferences}
          onNotice={onNotice}
          onViewDay={value => dispatch({ type: 'openDay', day: value })}
        />
      ) : showPicker ? (
        <MealsScreen
          key={week + ':' + day + ':' + view.editing}
          plan={view.plan}
          day={day}
          eligible={eligible}
          catalog={catalog}
          preferences={preferences}
          done={view.dayDone}
          custom={view.custom}
          teletalWeek={week}
          dispatch={dispatch}
          onOpenSettings={() => setDialog('preferences')}
        />
      ) : (
        <main className={step === 'overview' ? 'review' : 'picker'}>
          <div className="placeholder-card" role="status">
            <h2>
              {!week
                ? 'Most nincs olyan hét, amelyre rendelhetsz.'
                : catalog === null
                  ? menu.failed
                    ? 'Az étlapot nem sikerült betölteni.'
                    : 'Az étlap betöltése…'
                : availableDays.length > 0 && !eligible.length
                  ? 'Válassz rendelési napokat a Hét lépésben.'
                  : 'Erre a hétre már nem rendelhetsz.'}
            </h2>
            {week && menu.failed && catalog === null && (
              <button type="button" className="button secondary" onClick={menu.retry}>
                Újra
              </button>
            )}
          </div>
        </main>
      )}
      <StepBar
        nextLabel={
          step === 'week' ? (canReset ? 'Folytatás' : 'Válogatás indítása') : step === 'meals' ? mealsNext.label : undefined
        }
        step={step}
        dayAction={dayAction}
        backLabel={step === 'meals' ? mealsBack.label : undefined}
        onBack={() => (step === 'meals' ? mealsBack.go() : dispatch({ type: 'navigate', step: 'meals' }))}
        onNext={() =>
          step === 'overview'
            ? setDialog('cart')
            : step === 'meals'
              ? mealsNext.go()
              : dispatch({ type: 'navigate', step: 'overview' })
        }
        disabled={step === 'week' ? !eligible.length : step === 'overview' && !order?.lines.length}
      />
      {dialog === 'preferences' && (
        <Modal name="Beállítások" onClose={closeDialog} className="preferences-dialog">
          <PreferencesForm
            preferences={preferences}
            catalog={catalog}
            onSave={value => {
              dispatch({ type: 'savePreferences', preferences: value });
              closeDialog();
            }}
          />
        </Modal>
      )}
      {dialog === 'resetPlan' && (
        <Modal name="Újrakezded a heti válogatást?" onClose={closeDialog}>
          <p>A hét mentett választásai és válogatási előzményei törlődnek.</p>
          <div className="modal-actions">
            <button type="button" className="button secondary" onClick={closeDialog}>
              Mégse
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                dispatch({ type: 'resetWeek' });
                closeDialog();
              }}
            >
              Újrakezdés
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'cart' && (
        <Modal name="Ételek küldése a Teletál-kosárba" onClose={closeDialog}>
          {catalog && <CartDialogContent plan={view.plan} catalog={catalog} preferences={preferences} />}
        </Modal>
      )}
    </>
  );
  return <DetailsContext value={details.context}>{screens}</DetailsContext>;
}
