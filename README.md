# personal-hub-admin

personal-hub's admin app, also the phone app: a phone-first shell (a tab bar on the phone, a rail
on wide screens), a Home the owner assembles from a catalog of widgets, and every service's
pages. A client of the platform's private GraphQL API, logging in through the platform's identity
provider; a platform service personal-hub runs from a pinned image.

```sh
make mock     # the app on http://localhost:5180 against the mock API (no platform needed)
make check    # TypeScript, unit tests, browser tests against the mock API
make dev      # this checkout in a running personal-hub, instead of the pinned image
```

See `AGENTS.md` and `docs/architecture.md`.
