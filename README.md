# personal-hub-app

The new admin app of personal-hub: a phone-first shell (a tab bar on the phone, a rail on wide
screens), a Home the owner assembles from a catalog of widgets, and every service's pages. A
client of the platform's private GraphQL API, logging in through the platform's identity provider.

```sh
make mock     # the app on http://localhost:5180 against the mock API (no platform needed)
make check    # TypeScript, unit tests, browser tests against the mock API
```

It is built beside the current admin app (`personal-hub-admin`), which stays in production until
this one has every page. See `AGENTS.md` and `docs/architecture.md`.
