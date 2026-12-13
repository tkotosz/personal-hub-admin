# personal-hub-admin

The admin app of [personal-hub](https://github.com/tkotosz/personal-hub): every service's screens
in one web app (also installable on the phone), a client of the platform's private GraphQL API.
Services are headless; this app is their one client. It logs in through the platform's identity
provider (Dex) and sends every call to `/graphql` on its own address (gateway-admin), files
through the file route (`/files/…`, `/ids/…`).

```sh
make mock           # the app on http://localhost:5173 against the mock API (no platform needed)
make check          # TypeScript, unit tests, browser tests against the mock API
make dev            # this checkout in a running personal-hub, instead of the pinned image
```

A platform service: personal-hub runs it from a pinned image (`tkotosz/personal-hub-admin`, no
deploy of its own). A release is a `v<VERSION>` tag (the image workflow publishes the image),
then a pin bump in personal-hub. See `AGENTS.md`.
