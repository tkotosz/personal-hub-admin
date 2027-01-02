# personal-hub-admin

personal-hub's admin app, also the phone app: a phone-first shell (a tab bar on the phone, a rail
on wide screens), a Home the owner assembles from a catalog of widgets, and every service's
pages. A client of the platform's private GraphQL API, logging in through the platform's identity
provider.

```sh
make mock     # the app on http://localhost:5180 against the mock API (no platform needed)
make check    # TypeScript, unit tests, the package, browser tests against the mock API
```

See `AGENTS.md` and `docs/architecture.md`.

## The package

`packages/adventure-kit` has the pages of a trip, a trail and lakes and the map, for this app and for the owner's site. It is released on its own, as a
file of the GitHub release `kit-vX.Y.Z`; its `README.md` says what is in it.

## The image

`tkotosz/personal-hub-admin:X.Y.Z`, published by the release `vX.Y.Z`. HTTP on port 8080: the app.
HTTP on port 8081: the page guests of a shared trip get, for a public address (`/trip/<address>`, of a planned day `/trip/<address>/day/<number>`, and its files below
`/trip-page/assets/`). It asks `/trip/<address>/data`, `/trip/<address>/photos/<name>`, for a video `/trip/<address>/photos/<name>/clip`, and of a plan `/trip/<address>/sights` and
`/trip/<address>/files/<name>` on the same address, which the service `trips` answers.

| Setting | What it is |
|---|---|
| `AUTH_HOST` | The identity provider's host name; the login client is `admin` |
| `SITE_HOST` | The host name of the owner's public site, such as `example.org`: only to show the address a trip, a trail or a kit will have there. Optional; without it that address begins with `/adventures/` or `/gear/` |

The app calls the hub's API on its own address (`docs/architecture.md`).

**The services it needs.** A page whose service is not there, or is older, can't load its data. For the owner's site it needs `activities` 1.23.0,
and for everything these, which are deployed before this app:

| Service | From | For |
|---|---|---|
| `inventory` | 1.7.0 | the photo of a thing chosen for visitors (`chooseSitePhoto`, `Item.sitePhoto`) and `InventoryKit.privateElsewhere`: without them no thing and no kit can be opened |
| `photos` | 1.6.0 | where the small picture of a photo is (`Photo.thumbnailPath`, and its route `/thumbnails/`): without it no photos can be loaded; the file of a photo itself (`Photo.original`, from 1.4.0): without it the deck shows small pictures only, and the viewer the large ones; `Photo.clip`, `Photo.clipState` and `makeClips`: without them no video plays |
| `trips` | 0.12.0 | the plan of a shared trip (`/trip/<address>/data`, `/sights`, `/files/<name>`): without it guests see only what was done; the warnings, the ways by car and the links of a planned day, and where its sights are on the way (`PlanDay.warnings`, `drives`, `links`, `PlanSight.alongMeters`): without them no planned trip can be opened; where the small pictures are (`thumbnailPath`): without it neither a trip, a trail nor the page Adventures can be opened; how far down a trip and its days went (`elevationLossMeters`): without it no trip can be opened; when an activity really ended (`endedAt`) and where along the way a photo was taken (`alongMeters`): without them no trip can be opened; the lakes (`lakes`): without them `/lakes` can't be loaded and the map has no Collections; the year (`tripYear`, 0.10.0) and what is planned for a trip (`tripPlan`, from 0.9.0): without them neither the page Adventures nor a trip can be opened; the main photo of a day and of an outing (`mainPhotoId`, 0.8.2): without it no trail can be opened; `hasClip` and the clips of a shared trip: without them no video plays for guests |
| `explore` | 0.15.0 | the star of an idea (`Spot.isStarred`): without it the ideas can't be opened |
