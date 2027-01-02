# adventure-kit

The page of a trip, the page of a trail, the pages of lakes ridden around and the map, as personal-hub's admin app and the owner's site draw them. It gets data and
knows nothing of where it comes from. React components and styles, no dependency but its peers: `react`, `react-dom` and
`maplibre-gl`.

| Import | What is in it |
|---|---|
| `@tkotosz/adventure-kit/trip` | `TripView`, and the types of what it draws (`TripShown`) and of what only the owner has (`TripTools`) |
| `…/trail` | `TrailView`, `TrailShown`, `TrailTools` |
| `…/lakes` | `LakesView` (the list), `LakeView` (one with its laps), `LakeDrawing`, `doneText` (`4 of 10`), `lapHours` (the time of a lap, never rounded up), and the types `LakesShown`, `LakeShown`, `LakesTools`, `LakeTools` |
| `…/map` | What the map is given (`OnMap` and its types), where someone was (`beenAreas`, `areasByZoom`), shapes, polylines with 5 or 4 decimals (`decoded`, `decoded4`), `setMapWorker` |
| `…/engine` | The map itself: `showHubMap`, and `mapOf` for other maps. It brings MapLibre along (1 MB), so import it only with `import()` |
| `…/words` | Days, numbers, sports and weather in words, and what a list of adventures says: pure functions |
| `…/ui` | Parts for the pages around the views: pictures, a video (`Video`), how far up and down (`UpDown`), icons, a box for a map (`MapBox`), one with buttons that can fill the window (`MapFrame`, `useFullScreen`), `useOver`, `useIsWide` |
| `…/tokens.css`, `…/styles.css` | The colors; everything else. An app loads the tokens, its own styles, then `styles.css` |

## Using it

```tsx
import '@tkotosz/adventure-kit/tokens.css';
import '@tkotosz/adventure-kit/styles.css';
import { setMapWorker } from '@tkotosz/adventure-kit/map';
import { TripView } from '@tkotosz/adventure-kit/trip';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

setMapWorker(workerUrl); // once, before the first map: only the bundler knows the address (this is Vite's way)

const pictures = { small: (photo) => photo.picture.small, large: (photo) => photo.picture.large };

<TripView trip={trip} pictures={pictures} bar={<a href="/">Back</a>} tools={null} foot={<p>…</p>} />;
```

- **Types say what is drawn.** An app's own types may have more and are given as they are. Without `takenAt`, `startedAt` or
  `timeZone` only days are told, no times.
- **`pictures`** gives addresses. `small` (undefined: there is none) and `large` are asked for when a photo comes near the screen. `large` is a text, or a promise for one that has to be loaded first; null: there is none, the small one stays.
  Where an `<img>` can't load the small ones by itself, such as behind a login, `loadSmall(address)` gives an address it can, asked for when the photo
  comes near the screen; give the same promise when it is asked again, and a new one after it failed: it is asked when the photo
  comes onto the screen the next time or the connection is back. `whole`, which
  can be left out, is the photo itself, for the viewer only. `clip`, which can be left out too, is what plays of a video: see below. Keep the object (outside the component, or `useMemo`): another one asks again.
- **`mainPhotoId`** of a day or an outing, which can be left out: its large photo, first in the row on a phone. Without it the first landscape photo is large, else
  the first. The cover of a trip or a trail changes no day.
- **`elevationLossMeters`** of a trip and its days, which can be null or left out: how far down it went, beside the climb (`↑ 1 250 m ↓ 1 480 m`).
  On a phone it stands below the climb, in the place of its word. `UpDown` of `…/ui` draws the two on other pages.
- **A trip of one day** (`from` is `to`, and there is one day) gets a page of its own kind by itself: its heights as wide as the page, and the day by the clock. For that the
  trip tells more, all of which can be null or left out: `timeZone` and `startedAt`, `endedAt` of an activity, when it ended with its pauses (never worked out from
  `durationSeconds`, which has none), `takenAt` of a photo, and its `alongMeters`, how far along the way of the day it was taken, all activities one after the other. Give more
  `heights` than for other trips (about 500): they are drawn across the window. What is missing is left out.
- **Videos** (`isVideo`) have a ▶. With `pictures.clip` they play in the viewer, after a tap and without sound until that is turned on; nothing
  is asked for before, and going on to another photo ends it. It gives the address of the video, or a promise for one that has to be loaded
  or made first: `tell('Loading, 40%')` is shown meanwhile, null is the answer when it can't be played (what was told last stays), and `signal`
  ends when nobody waits any more. An app that knows that there is nothing to play yet says `hasClip: false` on the photo. A page with a
  security policy needs `media-src` for the addresses.
- **`tools`** is what only the owner has: the buttons in a photo, and slots for what stands below a day or an outing. With null there
  is no button, form, link or word of theirs, and a trail's stamps are stamping points passed. With tools the app styles `.btn` and
  `.error` itself.
- **`planned`** of a `TripView`: encoded lines of the ways that were planned, drawn pale and dashed under the routes, with a button that hides them.
  Nothing else of a plan is known here, and a page for others leaves it out.
- **`planned`** of a `TrailView`: the numbers of the stages that are planned, which get stripes in the heights and a word in the list, and a
  part that tells about it. The owner's only: a page for others leaves it out, and nothing of it is drawn then, whatever the trail it is given holds.
- **`color`** of a `TrailView`: its color where the app shows the trail elsewhere, too, as on a map of all. Without it, trails on foot
  have one and trails by bike another.
- **Lakes:** `LakesView` gets the list: how many were ridden around, all of them at one scale, and below each other those that were and those still to ride, in the
  order they are given. `LakeView` gets one lake and its `title`, as an app may call the page other than the lake: a bar for each lap, and their photos. Both have the map,
  which goes to what is read or touched (what was touched stays until the page is scrolled on), and take a `color`, and `tools` as above (`underLap` is for the lap that is touched). `hrefOf(lake)` of the list is the address of a lake's page, or null;
  `onGo(href)` is called for a plain click on it. `LakeDrawing` draws the water and the way in kilometers: lakes seen together get the same `perKilometer`, in pixels or as
  a length of CSS, so a page can go by its width without a script. While `sums.count` is 0 the way is dashed, in the drawing and on the map. Outlines come from OpenStreetMap: the two views name its contributors, and a page with a
  drawing of its own has to. Their elements are `.trail.lakes` and `.trail.lake`, with the styles of a trail's page: an app keeps its own classes clear of these.
- The photos over the page add a step to the browser's history, so Back closes them (`useOver`).
- **Full screen:** the last button of a map lets it fill the window; it, Escape and Back lead back. Once a map was moved by hand, a button fits it to the whole again, but not on a trip of one day. It is done with a `<dialog>` and CSS, because iPhones have the
  browser's own full screen for videos only. In a page that asks for it (`viewport-fit=cover`) the buttons stay clear of the phone's edges. Another
  map gets it with `MapFrame`, in an element with a size and a `position`, and `useFullScreen` in the page around it.

## The map

```ts
const { showHubMap } = await import('@tkotosz/adventure-kit/engine');
const map = showHubMap(box, { content, focus, view: null, covered: 0 }, (tap) => …, () => showSomethingElse());
```

`content` (`OnMap`) is all that is on it: areas, routes, summits, pins, adventures and photos. A layer is drawn again when it is
another object. `map.draw(content)` changes it, `map.go(focus)` moves it. Null, after the last function was called: it can't be shown.

- **Adventures** are bright lines with a glow, dashed where they are ahead, each with its name beside it where there is room; the border of the name is dashed while nothing is done. With an
  `href` the name is a link, else a button; both, and a tap on the line, call `onOpen(id)`. `lit` makes one stand out, as the mouse
  and the focus do. `onPoint(id)` tells the page which one that is, or null. One with `isUnder` lies under the others, and its name only
  gets a place they leave.
- **`unlit`** names adventures that are not lit yet: they are as dim as the others are beside a lit one, and one that is taken off the list
  comes up softly, so an app can light them one after the other. `onDrawn()` tells once when the lines are there.
- **Areas and routes with `isBackground`** are only to be seen: a tap goes to what is under them, and areas are fainter and without borders.
- **`onMoved(view)`** after each move tells how close the map is: for what is only loaded up close.
- **As the top of a page:** `isFixed` (nothing moves it but the app, so the page scrolls), `covered` with all four edges, `onReady`, then
  `map.fly(focus)`, a slow flight from the globe that tells when it is there. `hasLabels: false` keeps the names away until then.

## Working on it

The admin app takes it from this folder as it is (npm workspaces): there is nothing to build. `make test-kit` packs it, installs the file in an
empty Vite app and builds that. `src/imports.test.ts` checks that it imports nothing of the app, and MapLibre only in the engine.

A release: raise `version` in `package.json`, and once that is on `main` push the tag `kit-v<version>`. The workflow `kit.yml` runs the checks and
makes a GitHub release with the packed file, which another app installs by its address:
`https://github.com/tkotosz/personal-hub-admin/releases/download/kit-v0.8.0/tkotosz-adventure-kit-0.8.0.tgz`.
