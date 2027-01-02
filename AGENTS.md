# AGENTS.md

personal-hub-admin is personal-hub's admin app, also the phone app: a widget dashboard (Home) and
every service's pages, a React app (Vite, TypeScript) served by nginx; a platform service of personal-hub. personal-hub's
architecture and contract are the source of truth for the API, the login and the file route. How the app is put together: `docs/architecture.md`.

## Commands

Everything runs in containers (Node from the pinned image; the browser tests in Playwright's).

- `make lint` — TypeScript (strict, no emit), including the package, the mock and the Vite configuration.
- `make test` — unit tests (Vitest, `*.test.{ts,tsx}` in `src/` and `packages/*/src/`); among them every widget's query
  run against the schema snapshot (`src/home/catalog.test.tsx`).
- `make test-kit` — the package `packages/adventure-kit` packed, installed in an empty Vite app, type-checked and built.
- `make test-browser` — Chromium against the mock API (`tests/browser/`): Home, Edit Home, the
  widgets' links, failing and missing services, Quick add, every page. No platform needed. One file per topic, what they
  share in `app.mjs`; a new `*.test.mjs` is picked up by itself. What only other apps use of the package has a page here (`kit/`): adventures on the map, and the pages of lakes as visitors get them. `shard=2/5` runs one part, as CI does; `jobs=4` runs four
  files at a time, on a computer with idle cores.
- `make check` — all of them.
- `make mock` — the app on http://localhost:5180 against the mock API, for working on pages.
  Without Docker: `npm ci && npm run mock`.
- `make schema` — refreshes `schema/admin.graphql`, the snapshot of the composed admin API: `make schema
  from=<file>`, a hub's composed `admin.schema.graphql` (personal-hub keeps it in `var/supergraph/`). Refresh it when a service's
  API changes, in the same change as the widgets and pages that use it.

**This repository builds a Docker image and knows nothing of where or how it runs.** What the image accepts is
in the README ("The image"): keep it in step with the code. Which version runs, with which settings,
containers, labels and volumes, is decided in personal-hub (`services/admin.yaml`), and so is running this
checkout on the local hub (there: `make dev service=admin`).

**A release** is a GitHub release `vX.Y.Z` on `main` (`gh release create v1.2.3 --generate-notes`): it runs the
checks and publishes `tkotosz/personal-hub-admin:X.Y.Z`, once; the tag is the only version. Its notes say
when a release needs a new setting, container or event label, which then changes in personal-hub with the version.

**The package has releases of its own**, for the owner's site: a tag `kit-vX.Y.Z`, the version in `packages/adventure-kit/package.json`, runs
`.github/workflows/kit.yml`, which attaches the packed file to a GitHub release that is not the latest. The app does not use it: it
takes the package from the folder. A change of what the package exports needs a new version there.

## The mock API

`mock/mock-api.ts`, a Vite plugin active with `--mode mock`: the app runs unchanged against it.

- `/config.json` and `/mock-oidc/…`: an OpenID Connect stand-in that logs in at once as the owner.
- `/graphql`: every operation runs against `schema/admin.graphql` with made-up answers. An operation the real API would refuse is refused here too.
  `savePreferences` keeps what it is given in memory, per `mock-session` cookie. So does the
  made-up mailbox of the sorting page (`mock/mail.ts`) and the kitchen of the Food page (`mock/food.ts`).
  Operations named `Base…` are answered by `mock/base.ts`, whose events go on happening.
- Cookies for the browser tests: `mock-session=<id>` (a session of its own), `mock-fail=<operation>,…`
  (those operations answer an error: a failing service), `mock-missing=<field>,…` (those root
  fields are left out of the schema the app inspects: a service that is not running).
- `mock/activities.ts`: the invented activities of the list and of the map of the routes.
- `mock/explore.ts`: invented countries, regions and towns (a country with towns, one still waiting for them, one without); marks are kept per session, and the session `explore-problem` has a reading problem, `explore-deleted` a deleted activity on every day.
- `mock/spots.ts`: invented places to visit, some of them routes (long, crossing, rough, one without its line), two of them starred; what is near is measured as the service does. Changes are kept per session, and the session `spots-none` has none.
- `mock/trips.ts`: an invented trip with a day of every kind (many towns, summits known and new, no activity, two activities and one left out, no photos), one of a single day (`kettle-hill-day`: 168 flat kilometers, then a hill, with photos along the way and after the arrival) and an empty one; their days have 120 photos for the picker: every ninth a video, the eighth without a thumbnail, the eleventh a HEIC file without a large picture until it is asked for, the twelfth a damaged file; `mock/clips.ts` has what plays of the videos, and which have no clip. Changes are kept per session, and the session `trips-none` has none. A shared one is at `/trip/<address>` for every session, as guests get it (`mock-fail=guest`: it can't be loaded).
- `mock/plans.ts`: what is planned for the invented trips of 2027. In the mock it is always 6 May 2027: one trip is over, The Lantern Coast is under way (it has all a plan can have, and day 3 is today), four are planned and one has no plan. Over Kettle Hill is an outing of two days on foot on The Lantern Way, with other dates, and what a day can have around it: warnings, ways by car, pages elsewhere, and sights on the way and off it; Past Owl Rock, of 2026, became part of that trail, and nothing of the geese became part of theirs. A page that looks at the clock is tested with the browser's set to that day. The file `damaged` has no way in it. Changes are kept per session, and the session `trips-none` has none.
- `mock/trails.ts`: an invented trail with a chapter of every kind, an activity the hub asks about, one that only came by and one that was not part of it, a trail nothing was done of, and a finished one by bike. What is done is measured from the outings, so an answer changes it. Changes are kept per session, and the session `trips-none` has none.
- `mock/lakes.ts`: eight invented lakes, four of them ridden around: Mirror Lake nine times over six years (once in five days, once with a reason why it is not the fastest, once as a part of a longer ride, once put in by hand; one ride is left out), Lantern Lake, whose place to visit is still an idea, Kettle Pond, and Fog Mere only as a part of a longer ride. One of the open ones has no way to draw. Two rides around Mirror Lake are in no lap, for `addLap`. Their places to visit are in `mock/spots.ts`, but not in the list `spots`. Changes are kept per session; the session `trips-none` has none. `mock/water.ts` draws the water and the ways; the owner's site has the same two files in its mock.
- `mock/site.ts`: what is on the owner's site but the kits, per session: nothing at first. It refuses as the service trips does; the session `site-none` is a hub without a site, and in `site-waiting` a change of a page waits for other services.
- `mock/orders.ts`: invented orders, one of every kind, changed per session; the session `orders-none` has none.
- `mock/kits.ts`: the invented things of the inventory and kits of them (one with bags, variants, a drawn photo with outlines and a thing that is gone, one that describes a bike, an empty one), two things with photos, and what of them is on the owner's site, changed per session; the session `kits-none` has no kits, `site-none` no site.
- `/thumbnails/<id>.webp`: a photo's small picture, one of a few invented ones; without the login it is refused, as on the hub.
- `/files/…`, `/ids/…`: uploads accepted, downloads answer a made-up file, a picture that was uploaded itself; an activity's (`mock/wornways.ts`) a made-up track.

## Layout

- `src/App.tsx`: the login gate; `src/shell/`: the tab bar and rail, the routes, Quick add, Apps.
- `src/services.ts`: the services this app knows (name, sign, address, the root field
  that tells whether it runs). `src/available.ts`: which root fields the composed API has.
- `src/home/`: Home, Edit Home, the layout operations (`layout.ts`) and where layouts are kept
  (`layoutStore.ts`); `widgets/<service>.tsx`, one file of widget definitions per service;
  `catalog.ts`, every widget.
- `src/<service>/`: a service's pages and its API calls (`api.ts`).
- `packages/adventure-kit/`: the pages of a trip, a trail and lakes, the engine of the one map, and how days, numbers and weather are written: what the owner's
  site shows, too. Its `README.md` says how it is used.
- `src/adventures/`: the page Adventures; the year on it is in `src/plans/year/`, and the ideas for trips, the places to visit, in `src/ideas/`.
- `src/lakes/`: the list of the lakes worth riding around and a lake with its laps; their cards are on the map's first page (`src/mapPage/Collections.tsx`).
- `src/mapPage/`: the page around the one map (`/map`), with its views, layers and addresses.
- `src/plans/road/`: the page for the road (`/trips/<id>/today`), and its sums.
- `src/guest/`, `trip.html`: the page guests of a shared trip get, with its plan or what was done, a build of its own for a public address.
- `src/site/`: what the owner has on their public site: the switches on a trip, a trail, a lake, a kit, an activity and the map (that of the list of lakes is in `src/lakes/`), and the photo of a thing.
- `src/ui/`: shared parts (rows, tiles, sheets, the track line).
- `public/`, `nginx/`: the manifest, the service worker (Web Push, the share target), security headers.

## Rules that are easy to break

- A widget is a definition in `src/home/widgets/`; it is added to `catalog.ts` and its query is
  checked by the catalog test. A widget id never changes once a layout may have saved it
  (unknown ids are dropped from saved layouts).
- A list widget's row gives `to`, its item's address, whenever the item has a page or a view of
  its own; the card follows it (a list or visual card is not one link, a tile is).
- Every page has a tile in Apps: a new one that is not its service's main page goes into
  `MORE_PAGES` in `src/services.ts` (`src/services.test.ts` checks the shell's routes).
- Page addresses are stable (`/reminders`, `/adventures/ideas?place=<id>`, `/activities?activity=<id>`, `/activities?from=YYYY-MM-DD`,
  `/browse?path=…`): notification and search links point at them. One that has to change leads to its new address for good
  (`src/mapPage/moved.ts`).
- `packages/adventure-kit/` imports nothing from the app (a test checks it) and has nothing in it that only the owner may see: that comes
  in as `tools`. It is public: guests of a shared trip and the visitors of the owner's site get it.
- What `src/guest/` imports is public, styles too: nothing of the owner's may come along (`src/guest/imports.test.ts` lists its files).
- A page or widget never fails the whole screen: a widget shows "could not load" with Retry,
  a page its own error with Retry.
- `useEffect` callbacks never return a value: `() => { scrollTo(0, 0); }`, not
  `() => scrollTo(0, 0)` (browsers' scroll methods return a Promise, which React takes for a
  clean-up and crashes on).
- Wornways' version (`@tkotosz/wornways-embed`) and the one in the wornways service (`WORNWAYS_TAG` in its Dockerfile) must be
  the same, or the hub makes no videos for the editor. Dependabot raises only the package, and its pull request merges by
  itself: before releasing this app, compare the two, and release and deploy the service with it when they differ.
- Pin exact package and image versions. No real personal data in tests or mocks.
