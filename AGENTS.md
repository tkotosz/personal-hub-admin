# AGENTS.md

personal-hub-admin is personal-hub's (`tkotosz/personal-hub`) admin app: every service's screens,
a React app (Vite, TypeScript) served by nginx. It is a **platform service** (personal-hub's
`docs/architecture.md`, "Platform services"): the platform runs it from a pinned image of this
repository; there is no deploy of its own. personal-hub's architecture and contract are the
source of truth for the API, the login and the file route.

## Commands

Everything runs in containers (Node from the pinned image; the browser tests in Playwright's).

- `make lint` — TypeScript (strict, no emit), including the mock and the Vite configuration.
- `make test` — unit tests (Vitest, `src/**/*.test.ts`).
- `make test-browser` — Chromium against the mock API: logs in through the mock identity
  provider, every screen loads without an error, the main actions go through
  (`tests/browser/`). No platform needed.
- `make check` — all three; CI runs the same.
- `make mock` — the app on http://localhost:5173 against the mock API, for working on screens.
- `make schema` — refreshes `schema/admin.graphql`, the snapshot of the composed admin API, from
  a running personal-hub (`PLATFORM_DIR`, default `../personal-hub`; its `bin/compose-schema`
  writes `var/supergraph/admin.schema.graphql`). Refresh it when a service's API changes, in the
  same change as the screens that use it.
- `make image` — builds the release image locally, `tkotosz/personal-hub-admin:<VERSION>` (the
  Makefile's `VERSION`), as the image workflow publishes it; personal-hub's `compose.yaml` pins
  that tag.
- `make dev` — with personal-hub running beside this repository: builds this checkout as
  `tkotosz/personal-hub-admin:dev` and runs it in the platform instead of the pinned image
  (`compose.platform-dev.yaml`); personal-hub's `make e2e` then drives it for real.
  `make dev-stop` goes back to the pinned image.
- **A release:** bump `VERSION`, commit, tag `v<VERSION>`, push: the image workflow publishes
  the image; then bump the pin in personal-hub's `compose.yaml`.

## The mock API

`mock/mock-api.ts`, a Vite plugin active with `--mode mock`: the app runs unchanged against it.

- `/config.json` and `/mock-oidc/…`: an OpenID Connect stand-in that logs in at once as the owner
  (unsigned tokens: the app does not check signatures; gateway-admin does).
- `/graphql`: every operation runs against `schema/admin.graphql` with made-up answers. An
  operation the real API would refuse (a missing field, a wrong variable type) is refused here
  too. Every mutation succeeds; fields named `error` or `…Error` are null, and so are `deletedAt`
  (nothing made up is in a bin) and `pausedReason`. A `JSON` value is a small made-up rule
  document.
- `/files/…`, `/ids/…`: uploads accepted, downloads answer a made-up file.

## Layout

- `src/`: the app. `App.tsx` (login gate, screens by address), one `<Name>Screen.tsx` and one
  `<name>.ts` (its API calls) per service, `api.ts` (GraphQL to `/graphql`), `auth.ts` (OIDC with
  PKCE through Dex), `files.ts` (the file route). `search.ts` has `adminRoute`: a link into the
  app in the contract's short form (`/activities/<id>`, from search results and notifications)
  made into the screen's own address (`/activities?activity=<id>`).
- `public/`: files served as they are: `manifest.webmanifest` and `icons/` (the app is
  installable), `sw.js` (the service worker: shows the notifier's push messages and opens their
  link on a tap; a plain file, no build step), `privacy.html`. `src/notifications.ts` registers
  this device with the notifier and keeps it registered on every start (the worker can't call the
  API). A later feature that needs the worker (the Android share target) adds its `share_target`
  to the manifest and a `fetch` listener to `sw.js`: one worker, scope `/`.
- `nginx/`: serving the built files; `config.json` from the container's environment
  (`AUTH_HOST`); the security headers (strict Content-Security-Policy).
- `schema/admin.graphql`: the snapshot of the composed admin API.
- `mock/`, `tests/browser/`: the mock API and the browser tests against it.

## Rules that are easy to break

- Every service's screens live here (services have no UI); a service's screens come with its API
  change: refresh the schema snapshot in the same change.
- The app talks only to its own address: `/graphql` (gateway-admin), `/files/…`, `/ids/…` (the
  file route behind login-check), `/config.json`. Nothing from other sites (the CSP forbids it).
- An nginx `add_header` inside a `location` drops the server-level ones: every location includes
  the security headers.
- `sw.js` and `manifest.webmanifest` are served with `no-cache` (nginx): a new version must reach
  installed apps at once. Never ask for the notification permission on start, only after a tap.
- Pin exact package and image versions. No real personal data in tests or mocks.
