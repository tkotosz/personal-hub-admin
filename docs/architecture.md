# Architecture

The admin app is the one client of the platform's private GraphQL API (gateway-admin). It is a
static React app served by nginx on its own address; it talks only to that address: `/graphql`,
the file route (`/files/…`, `/ids/…`), the small pictures of photos (`/thumbnails/…`) and `/config.json`.

## Login

OpenID Connect with PKCE through the platform's identity provider (`src/auth.ts`). `App.tsx`
holds the gate: a silent login when a session exists, the login button otherwise, and the page
the owner asked for once logged in. Every call carries the access token; an expired session
sends the owner back through the login (`SessionExpired` from `src/api.ts`).

## Which services run

The composed API holds only the services that are running. At start the shell asks the API for
its root query and mutation fields (introspection, `src/available.ts`) and keeps them as the
available set. `src/services.ts` names, per service, the root field that shows it runs, and the pages
beside a service's main one (Orders, Ideas, Lakes, Coupons, nilmail, Daybreak, Tálválogató, Wornways, Base): Apps shows a tile for each. Whatever
belongs to a service that is not running is marked so (the Apps grid) or left out (Quick add,
Edit Home's catalog); nothing asks a field the API does not have.

## The shell

`src/shell/Shell.tsx`: under 700 px wide a bottom tab bar (Home, Search, Quick add, Notifications,
Apps), wider a rail on the left with the same five; a top bar with the app name and the account
menu. Pages are chosen by address (`history.pushState`, no router library); each page gets the
token, its path and query string, and `navigate`. Addresses are stable: links from notifications
and search results point at them.

## Home: widgets and layouts

A **widget** (`src/home/widget.ts`) is a definition in this app, not in a service: an id, its
service, a title, a description, a shape (tile, list or visual), at most one option (fixed choices or
live options loaded when editing), a GraphQL query with its variables, how it draws the answer, and the address it leads
to. A widget that must read each row it listed (a message's subject) has a second step, `more`,
which runs one more query with the first answer. The catalog (`src/home/catalog.ts`) lists them
all.

- **Loading.** Each widget on Home runs its own query (`WidgetCard.tsx`): a slow or failing
  service holds up only its own card, which then shows "could not load" with Retry. The last
  answer of each widget is kept on the device (`localStorage`) and drawn at once on the next
  open, then refreshed. A widget whose service is not running says so.
- **Layouts.** A layout is the ordered list of widgets with their options. There are two kinds,
  `phone` and `wide`, chosen by the screen's width when Home opens; each has a default
  (`layout.ts`). The layout operations (add, remove, move, change the option) are plain functions
  on that list.
- **Keeping them.** Layouts are saved in the hub through the `preferences` API
  (`preferences(key)`, `savePreferences(key, document)`; keys `dashboard.phone`,
  `dashboard.wide`), and kept on the device too, so Home draws at once. Without that API Home
  uses the default layout and Edit Home says it cannot save. A saved layout is read leniently:
  unknown widgets are dropped and unknown fixed options replaced by the first.
- **Edit Home** works on a draft of the layout; Save writes it, Cancel drops it.

## Pages

One folder per service under `src/`: its pages and its API calls (`api.ts`, typed queries and
mutations). Pages are built from the shared parts in `src/ui/`: rows, tiles, chips, facts, sheets
(a panel from the bottom on the phone, centered on wide screens), the error note with Retry, the
way back from an opened item. One item opens by a query parameter on the service's address
(`/videos?video=<id>`), so links from notifications and search results open it directly.

`/journal` lists what the services announced, kept by the journal service for 30 days. Most events are
bookkeeping (a rule that ran, search documents): the page leaves those types out until asked for
(`BOOKKEEPING`, `src/journal/api.ts`), and failures are listed whatever their type. An opened event shows
the events of its trace: what led to what. `?show=failures` and `?service=<name>` open it narrowed.

A provider's login page (connecting an outside account) answers at `/connections/callback`;
`App.tsx` keeps that answer before anything else, since a login may send the tab away first, and
the Connections page finishes the connect.

`/reminders` lists every open reminder of the automations service on its next day (overdue, today, the
next 7 days, then by month). The service lists a year at most and a repeating reminder once a day, so
the page asks for quarters side by side and keeps the first open day of each (`src/automations/agenda.ts`).
One form makes and edits a reminder; an edit replaces the definition as a whole, so what was not
touched, and what the form cannot show, goes back as it was (`src/automations/reminderForm.ts`).

A reminder has pages of its own: `/automations/reminders/<id>` (the reminder, with Done, Snooze, Cancel, Edit)
and the two addresses a notification's buttons open, which act at once on opening:
`/automations/reminders/<id>/done?occurrence=<day>@<revision>` and `/snooze?occurrence=…&for=<duration>`
(a number and `s`, `m`, `h` or `d`). A refusal (a stale occurrence) is shown in words and changes nothing.

`/decisions` ("To decide") gathers what waits for the owner's decision from every service, and nothing
else: no reminders, no failures (`src/decisions/waiting.ts`). Each source is asked on its own: one that
fails is named on the page and costs only its own rows, one that does not run has nothing waiting.
It is a deck (`Deck.tsx`): one card at a time with all there is to read on it, "Later" puts it at the back,
`?card=<key>` starts with one. Questions (the automations service's decisions), what the brain held, and rules and
skills to approve are answered on their card; the rest opens on its own page. With two choices the card is
swiped, the first to the right and the other to the left; with more, or with one that may not be undone, it has
buttons only. An answer is held for five seconds, to be undone, then sent (`holding.ts`; also on leaving the
page); one that fails brings its card back. The card moves sideways only, so a long text scrolls. Refusing a
change of a rule in force saves the approved text back; the rule never stops being in force.

`/anime` ("Anime season", `src/anime/`) is a deck too: the anime that start next season (`?season=this`: this one) and are not
on the owner's list, from the anime service. Right puts one on the list at MyAnimeList, left passes on it (the hub's
own note, taken back under "Not for you"), up opens the details; it shares the card (`SwipeCard.tsx`, with `up`) and the five
seconds to undo with `/decisions`. A card that moves up can't scroll its page, so it cuts the description. Covers come from
`cdn.myanimelist.net`, which the Content-Security-Policy names. A deck made from another list, such as a video's (the
connector's `make_anime_deck`), is one more tab, `?deck=<id>`, sorted the same way. A sorted deck loses its tab, and one can be
deleted before that; what was decided stays decided.

A question's choices show everything their actions are given, uncut,
since the answer runs them at once; one that may not be undone asks once more. `/decisions/<id>` is one
question, and `/decisions/<id>/answer?choice=<n>&key=<key>` the address of a notification's button, which
answers on opening; without the key, which only the notification has, it does nothing. A new kind of thing to
decide is one more entry in `SOURCES`; a rule or an agent needs none, it asks a question.

The brain's memories are at `/brain/memories`: one mind at a time (the owner's, or `?mind=<agent>`), the highest
score first, of every kind or one, or found by words and by meaning. Each has its page at
`/brain/memories/<mind>/<uuid>`, the address search results give. A memory's page shows its notes, files,
records at other services, links from either end and the open reminders whose `context` is `brain:<memory id>`; notes and
files are changed there, each change with its Undo. Links, kinds and properties are only shown. Wherever a
memory is shown, `MindLabel` says whose it is, by the mind its id starts with; the owner's name comes from the login.

`/agents` (earlier `/mind`, which still leads there) shows what the brain service gives the agents (Claude, ChatGPT, Gemini, Muse) at the start of every
conversation. Rules and skills are the same for all and followed, and only with the owner's approval of the exact text (`?memory=<id>`). The core is knowledge: the
memories with the most votes that fit in its length, with those next in line. Each agent has its own, from
the owner's mind and its own (`?of=<agent>`). `?core=<id>` opens one with
its votes and links, and the owner votes there; the brain weighs the votes and decides what is in.

What is shared to the installed app from the phone waits in the browser's cache until `/share/<id>` keeps
it in the brain: a link as a bookmark, anything else as a note, or on a memory found by typing; files go to
`brain/<kind>/<memory uuid>/` (`src/share/`). A web address belongs to one memory at most, so a page shared
again (without what only tracks who shared it) goes to the memory that has it. When a step fails, trying
again goes on from it, so nothing is kept twice.

A store's coupon is a memory of the brain service with a page of its own, `/coupons/<id>` (its reminder's
link): the barcode drawn from its text (`src/brain/Barcode.tsx`, loaded with the page), full screen on
white for the till, and Used, which writes the day on the memory and then withdraws the reminder
`coupon:<memory id>`. `/coupons` and the Home widget list the open ones.

## The service worker

`public/sw.js` shows Web Push messages. A message with a `group` replaces what is still shown of the
group, under a tag of its own (`<group>#<count>`, the count read from what is shown); a `sticky` one
is shown again, silently, when dismissed; `actions` become buttons whose links the tap opens.
Tested in `src/serviceWorker.test.ts` against a fake worker global.

## Checks

- Unit tests (Vitest): formatting, the layout operations, and the catalog: every widget's query
  (and its second step), with every option, runs against the schema snapshot with made-up answers and is drawn, so a
  field the API does not answer fails the test.
- Browser tests (Playwright, `tests/browser/`) against the mock API: the app as the owner uses it
  at phone and wide widths, including failing and missing services.
- The mock API (`mock/mock-api.ts`) answers from the schema snapshot (`schema/admin.graphql`,
  refreshed from the running platform), so the app is built and tested with no platform running.

## Daybreak

Sync makes one edition a day, at 08:00 Europe/Budapest, and keeps it: which stories are in it, their order, and
what the owner did with each. The page only shows it (`src/morning/`), so a phone and a computer show the same
morning. How stories are grouped and chosen is described in sync's README; a feed is part of Daybreak once it
has a topic, set in Sources.

- **Editions.** `loadMorning` reads the edition of a day, the days that have one and everything saved, in one query.
  The arrows go through the kept days. While the edition due is not made yet the page says so and looks again
  every 30 seconds; at 08:00, and when a sleeping tab becomes visible, it changes to the new day.
- **Stories.** Several papers with the same story are one card: "In 3 papers", and the others under "Also in" in its
  details. Where a section found more than it shows, the list of the edition says how much was left out.
- **Choices.** Pass, save and read go to sync one after the other (`chooseSyncStory`), and undo takes the choice back.
  One that could not be saved is shown with a Retry. Saved holds the saved stories of every edition.
- **Around it.** The Home widget `sync.daybreak` and the tile in Apps show how many stories of the edition are left;
  Base's Morning News room reads the same edition. Close returns to Home, also after opening a direct link.

Deck Kit supplies gestures, arrow keys, the reducer and undo. The illustrated covers are local SVGs: nothing is
loaded from a publisher until the owner follows a link.

## nilmail: sorting mail

`/mail/sort` (`src/mail/sort/`) sorts Gmail by swiping: piles, each a Gmail search with its own four swipes, on
Deck Kit. Like Daybreak it fills the screen, and Close returns to Home.

- **Mail.** The mail service reads and changes Gmail (`api.ts`); the page never calls Gmail and stores no
  mail. A pile loads in batches of 15, always from the newest, without the conversations already in the deck. A
  swipe's steps become one change (`changeOf`), and at most 50 conversations go in one request. A conversation Gmail
  refuses returns to the deck.
- **Settings.** Piles, swipes and the pictures switch are one preferences document, `mail.sorting`
  (`store.ts`), so every device shares them. If the page cannot read it, it starts with the default piles and saves
  nothing, so nothing is overwritten.
- **Styles.** Deck Kit and the app both style plain elements. While the page is open, `src/ui/pageStyles.ts` switches the
  app's stylesheets off and adds the page's own; closing puts them back.
- **Emails in a frame.** An email's HTML is cleaned (`email-document.ts`) and put into an empty document,
  `public/mail-frame.html`, or `public/mail-frame-no-images.html` while pictures are off. The two have their own
  security policy, in the file and in `nginx/default.conf.template` (keep both the same): no scripts, and pictures
  from anywhere or from nowhere. The app's own policy stays as strict as before. Never add `allow-scripts` to
  the frame: it shares the page's origin, so the page can size and darken the email.
- **Unsubscribe.** A one-click request goes out from the mail service; a web page or an email opens instead when the
  sender offers only that.
- **The widget** `mail.sort` counts the first pile: exactly where a label's own numbers give it, otherwise by Gmail's
  estimate, shown with `~`. Only the count is kept on the device.

## Trailers of the movies waited for

`/sources?trailer=<YouTube's id>` (`src/sync/Trailer.tsx`) plays a trailer in YouTube's player. Notifications of a new
trailer lead here, and so do the trailers in the list of movies waited for.

- **What the player needs.** The security policy allows frames of `www.youtube-nocookie.com`, and of no other site. YouTube
  refuses to play without knowing which site shows the video, so this one frame sends the app's address, which the
  app's `Referrer-Policy` hides elsewhere.
- **Only an id is taken** from the address, eleven letters, digits, `-` or `_`.
- **The video plays without sync's answer,** which only adds the names and the movie's other trailers.

## Food: what was eaten

`/food` (`src/food/`) shows a day (`?day=2027-01-04`) with its meals and their calories, `/food/weeks` a week with the
12 up to it (what lunch cost, and the average of the days with every meal entered: `weeks.ts`), `/food/lunches` every
lunch ordered from Teletál (`?lunch=2027-01-04/P` opens one), `/food/table` the owner's own table of foods and the usual
meals made of them, `/food/goal` how much they want to eat. A day to come shows only what is ordered for it.

- **An ordered dish waits until it was eaten**: it counts from its "Ate it" on, one portion, on the day that is shown. It
  waits on its own day and the two after it (food's `waiting`), as Friday's order can be for the weekend; each dish has a
  button of its own when several wait. Nothing counts by itself: a meal nobody told of is named, so a day half entered
  does not look like a day of eating little.
- **A lunch** is one dish of one day (`lunches.ts`), not a dish by its name: a menu for the whole day is called the same
  every time, so its courses are shown and searched too (food's `foodLunches`). Its details open from the list, the day
  and the widget.
- **A usual meal is one line**, "2 × Coffee", not its foods; tapped again in the sheet it is one more of it.
- **A meal keeps the calories it was entered with.** The sheet sends a meal as a whole, so a line whose food was
  corrected or removed since goes back with values of its own (`draftOf` in `draft.ts`), not with the new ones.
- **The target** is what the owner usually burns (health's `burnedDays`: the average of the four full weeks before) and
  their goal, set at `/food/goal` beside the course of the weight. What is left is not told of a past day with a meal
  nobody told of. Health is asked on its own: without it, or without the watch's numbers, the meals show all the same.
- **The widget `food.calories`** ("Calories") says the same of today.
- `balance.ts`, `draft.ts` and `words.ts` are pure and hold the rules; the mock keeps a kitchen per session (`mock/food.ts`).

## Tálválogató: planning the week's lunches

`/lunch` (`src/lunch/`) plans a week from Teletál's menu by swiping, day by day, up to a link that fills Teletál's cart.
It fills the screen, in Hungarian and in its own light colors, and Close returns to Home.

- **Menus.** The food service reads the weekly menus once a day; the page only asks food. A week is offered while
  one of its days can still be ordered for. The menu loads when its week is chosen.
- **Details.** Calories, photos, allergens and ingredients come one dish at a time (`details-queue.ts`), for the card on
  the screen, the next three, then the plan: food asks Teletál for those it does not have, which takes seconds. A dish
  without its details can still be picked. The photos come from Teletál itself, so the app's security policy names it
  (`nginx/security-headers.inc.template`).
- **Saving.** Each week's plan is a preferences document (`lunch.plan.2027-w01`), the settings another
  (`lunch.settings`), so a week planned on the phone can be sent to the cart on a computer (`store.ts`). Details are
  left out. Only what changed is saved, and coming back to the page takes over what another device saved. The page does
  not open when a plan cannot be read, so nothing is saved over it.
- **The cart.** Teletál has no address to add dishes by, so a bookmark does it on Teletál's own page: its code
  (`importOnTeletal` in `cart-shortcut.ts`) must stay in one function that uses nothing around it. A
  saved bookmark never updates itself, so a link says which version of the bookmark it needs, and asks for a newer one
  only when the cart does (more than three portions of a dish).
  On an Android phone the bookmark cannot run, so the same code is also a userscript for Firefox (`cart-script.ts`),
  which Vite writes to `/teletal-kosar.user.js`: Tampermonkey starts it on the weekly menu when the address carries a
  plan, and updates it from there, so its version is the time of the build. The dialog's links open Firefox by an intent.
- **`core/`** holds the rules (days, trays, limits, ideas) without React, with their tests.
- **The widget** `sync.lunch` (sync had the menus once, and saved layouts keep an id) counts the planned days of the week
  the page opens on. Only the count is kept on the device.
- **The widget `food.lunch`** ("Lunch") shows what is ordered, which is not the plan: the dishes of Teletál's confirmed
  orders, today's until 14:00, then the next lunch within two weeks. It opens `/food/lunches`, a dish its details.
- The dishes, prices and photos are Teletál's: the tests and the mock use invented ones (`mock/lunch-dishes.ts`).

## The one map

`/map` (Map in Apps) is one page for all that has a place: **Everything** (`/map`), where the owner was (`/map/places`), the routes
of the activities (`/map/routes`) and the summits (`/map/summits`). The page of the address is in a list beside the map from 900 px,
and in a sheet over its lower part on a phone. The ideas for trips are a layer, and found by name; a tap opens theirs on its own page.

- **The map stays while the pages change.** `MapPage.tsx` keeps it; a page puts its things on it with `useOnMap` (`onMap.ts`): what
  to show, where the map goes for it (`focus`, moved to only when its `key` is another one, so the owner can look around), and what a
  tap on them does. While a page loads, what was there before stays.
- **The Layers menu** (`layers.ts`) adds what else the hub knows, each view with its own choice, kept on the device (one made while the
  ideas were the layer `visit` still counts). A layer is
  loaded only while it is on (`useAround.ts`), and is drawn fainter than what the view is about. A tap on it opens its page.
- **Back** finds a page as it was left (`entries.ts`): how far the list was scrolled, how high the sheet was, where the map was. It is
  kept by the place in the browser's history, so opening the same address anew starts anew.
- **The engine is apart** (`packages/adventure-kit/src/map/`): it gets plain data and tells what was tapped, and imports nothing from the app.
  MapLibre comes with it on first use (`…/engine`). `hubMap.ts` finds what is under the finger, the smallest thing first: a pin, a summit, a line, an area.
  Every other map of the app (an activity's, a trip's, the still ones) starts from the same `base.ts`: the tiles, the worker, the colors.
- **Where the owner was** is countries far away, then regions, then towns (`been.ts`).
- **The sheet** (`useSheet.ts`) has three heights. Nothing around the list is fixed or has a z-index: a sheet a page opens lies over the
  tab bar.
- **Addresses from before** (`/explore…`, `/towns`, `/summits`, `/activities/map`, `/places`, `/map/visit`) lead to today's for good (`moved.ts`, called by
  the shell): notifications, memories and other services have links to them.

- **Collections** (`Collections.tsx`), on the first page above "My site", has a card for the list of the lakes and one for each lake with a page of its own
  ("Lakes" below). It asks by itself, and is not there while the API has no lakes.

## Summits

`/map/summits` shows the summits the activities and the photos reached, from the service explore, and an opened one its days as a
town does. One only photos reached is "by photo": with "I was not there" its photos do not count, and it moves to a closed list at
the end of the page, where that can be taken back. `?country=<code>` shows every peak of a country, the reached ones as green
triangles and the others gray, `&height=<meters>` those of at least that height. A country can have tens of thousands: it is
loaded when it is chosen, and the map draws the highest of those that would overlap (the engine's `summits.ts`). From far away it is given
only the highest of each part of the country: MapLibre can't draw more than 32,767 in one tile.

## Activities: the cards, the list and the map of the routes

`/activities` lists the activities, `/map/routes` draws where they went. Both have the same filters.

- **Everything is loaded at once** (`overview.ts`, `activityOverview`), and filtered on the device, so a change shows at
  once and the filters can count. The routes are most of the data, so only the map asks for them. The last answer is
  kept while the app is open: coming back shows it, and a new one replaces it.
- **The filters** (`filters.ts`, without React) are those of Wornways: period, sports, distance, and a place where they start
  or end. They are in the address, so Back undoes one, the list and the map hand them to each other, and a widget can
  link to a period (`?from=YYYY-MM-DD`). A place is not: the address only says there is one (`near=start`), and the
  place itself stays in the browser's session, because the proxy logs addresses and a start is often a home.
- **The map** draws the routes see-through, so a road gone often is brighter. A tap lists the activities under the finger, which are
  then in the address (`?picked=<ids>`, at most a hundred, as nginx refuses a long address). Virtual rides are left out until their sport is picked: nobody was on their roads.
- **Cards or a list** (`ActivityCards.tsx`): cards at first, for looking back; the compact list is for finding one. The device
  keeps the choice (`localStorage`). A card has its name and numbers at once. Its route, weather, place (the first town it reached), firsts and
  photos are asked for ten cards at a time, when one of them comes near the screen (`cardDetails.ts`), and kept while the app is
  open, so coming back finds the cards at the same height; those of the last two days are asked for again, as their route and
  weather come later. Without photos a card is still whole.
- **The cards' maps are still pictures** (`stillMap.ts`): a browser allows only a few live maps on a page, so one hidden map draws
  them one after the other, about 0.2 s each on a phone. Virtual rides have one too: most are on real roads. When the map's
  server does not answer, a route is a plain line. The map's and the weather's sources are named under the cards.
- **Back** from an opened activity goes to the cards, the list or the map it came from, as it was.

## Places: the countries, regions and towns

`/map/places` shows the countries the owner was in, `/map/places/FR` one with its regions, `/map/places/FR/123` a region (OpenStreetMap's
`relation/123`) with its towns and days. A country without regions is its own one: `/map/places/IS/IS`. `/map/places/towns/123` is a town
with its days, `/map/places/towns` every town at once. The explore service finds the places,
from the activities, the photos and what the owner says by hand; the page only shows them (`src/explore/`).

- **One page for every level** (`LevelPage.tsx`): the filters, the numbers, the map, the list.
- **The filters** are the bar of the activities' pages. A page says which filters it `has`: here source, period and sports. The
  service filters (`filterInput`), so the bar gets the sports from it and does not count. They stay on from level to level.
- **Borders are asked for apart from the numbers** (`useBorders`): no filter changes them. They are asked for again only when a
  country on the list has none yet, such as one just added. A region can have 800 towns: a list of them never asks for days or photos.
- **The map** fills what was visited, stronger with more days, on a logarithmic scale; the other
  regions have only their border, and open with a tap too. In a country whose towns are read a region is colored by the share of its
  towns visited, next to the region with the highest share; the legend says which of the two it is. The map shows
  the land that belongs together: an island far away, such as one overseas, is in view only once the owner was there (`cornersOf`
  in `places.ts`).
- **Regions not read yet** (`regionCount` is null): the country is drawn as a whole, and the page says so.
- **A mark by hand** (`MarkSheet.tsx`) wins over the activities and the photos. A place with nothing but a mark says so.
- **Towns** are read for the countries in the service's settings (`townCount` is null for the others). One is visited (near its
  center, or 20 or more photos inside its border), or `passed`: only its border was crossed, so it is still to visit, or neither. The
  map shows these as filled, pale, and with a border only. A city can be a region and a town with the same id, so whatever is kept by
  id also says which of the two it is.
- **With a filter on** the words are careful: a town outside the filter may have been visited all the same, so it is "not visited with
  these filters", not "never visited".
- **Routes**, switched on in the Layers menu, are drawn over the towns. A tap still opens the town. They follow the page's period and sports; virtual ones are always left out.
- **All towns** has its order and year in the address beside the filters (`townsAddress` in `places.ts`). The years come from the
  first days, so they are only there without a period.
- **An activity's towns** (`TownsEntered.tsx`) come from the activities service, whose ids are the same, and lead to these pages.
- **The days of a region or a town** (`PlaceDays.tsx`) come a page at a time, their photos when a day gets near the screen.
- **The last answers are kept** while the app is open (`useKept.ts`), so going up a level or coming back from an activity shows
  the page at once.

## Orders

`/orders` (`src/orders/`) shows what was ordered online, which the inventory service reads from the mails: to put away, on the
way, and the closed ones (`?show=earlier`). `?new` adds one by hand. `/orders/<id>` is one order; the notifications link to it.

- **Arrived** opens the list of its products at once (`PutAway.tsx`). Ticked is what the mail's reader took for something that
  stays. The ticked ones become items of a new purchase; nothing ticked only closes the order. "More is still to come" keeps it open.
- **A stray** is a parcel only its courier wrote about. The owner picks its order; the page then moves to that order's address.
- **Tracking links** (`trackingLink`, `orders.ts`) exist only for couriers whose page is known to take the number in its address.
- What an order's state is called and how it is colored is in `standing` (`orders.ts`), for the pages and the Home widget alike.

## Kits

`/inventory/kits` (`src/kits/`) is a tab of the inventory with pages of its own: lists of what is taken along, or of what a bike is
made of, with what they weigh. `/inventory/kits/<id>` is one kit; search results link to it.

- **Every sum is the service's.** A `+` after a weight says that something in it is not weighed yet; how many is said below it.
- **A kit is written whole** (`saveKit`), over the version that was read. `kits.ts` turns the kit into what is saved, with one line
  changed; `draft.ts` holds it while its frame is edited (`?edit`), where things point at their bag and variant by key, so a new name
  keeps them. Claude changes kits too, so each form saves over the version it was opened from, never over a newer one that the
  page has read meanwhile. Refused, one line's form is saved once more over the kit as it is now, when that still has the line as
  it was; the frame's draft stays on the page until the owner starts again from the newer kit, and is kept when the page is left.
- **Photos** (`KitPhotos.tsx`): one or two of it all packed, uploaded as they are into `inventory/kits/<kit id>/` of the hub's files, with the
  size they are shown in. The outlines of the bags are measured in that size and traced by Claude, there is no drawing tool: the
  page says so where a photo has none. They come from elsewhere while the page is open, so a change of the photos that is refused
  (`KIT_CHANGED`) is made once more on the kit as it is now. One to take off that is off already is done, as its
  answer may have been lost. `draft.ts` gives the outline of a bag its new name, and lets it go with the bag. Numbers stand on the bags and their names below the photo, as names of bags side by side would cover each other. A photo that is
  taken off stays in the hub's files.
- **On the scale** (`?weigh`, `Weigh.tsx`) goes through what was never weighed at home. A weight belongs to the item, so it counts in
  every kit; only a part of an item and a thing in words have their own.
- **By kind or by bag** and the variant shown are in the address (`?by=bag&for=Winter`), so coming back from a thing finds them.

## Ideas: the places to visit

`/adventures/ideas` (`src/ideas/`) shows the places and routes the owner saw in videos and wants to go to. In the code and in the explore
service's API one is a **spot**: there a place is a country, a region or a town. An agent saves them; the page is for looking, small
corrections and making a trip of one. The pages of where the owner has been know nothing of them.

- **Someday** are those with a star (`isStarred`), set and taken away on the card. They stand above the others, which are grouped by country, and on
  the page of the year. One that was visited is not among them.
- **Plan it** makes a trip of one (`src/plans/year/NewTripSheet.tsx`): the trip keeps its id, and so its note, links and line.
  Its form takes the place of the card, and Back leads from it to the card.

- **Every spot is loaded at once** and filtered on the device (`spots.ts`): still to visit, been or all, a country, a kind. The
  filters are in the address, and so is an opened spot (`&place=<id>`), so Back closes its card. `/adventures/ideas?place=<id>` is its
  address for links from elsewhere, whatever the filters.
- **A route** is a spot with a line (`Spot.route`), of the kind `ROUTE` or any other; the spot is at its start. One that is not exact
  goes straight from place to place: it is dashed, and its length is the least it can be ("over 230 km").
- **What is near** (`spotsNear`) is measured by the service, from line to line; `nearText` in `near.ts` makes a sentence of its
  numbers. A card asks for it when it opens (50 km). `?near=<id>&within=100` shows only one spot and those near it, on the
  map and in the list; the other filters choose among these. A card opened from another card goes back to it, Close to the list.
- **GPX files** are read and written on the device (`gpx.ts`), without a library: the service only gets and gives encoded lines.
  One with very many points is made simpler before it is sent. Addresses of files are for agents, not for this page.
- **The map** is the page's own, not the one of `/map`. It has a pin per spot with the sign of its kind (`kinds.ts`, the same in the list);
  alike kinds share a color. Pins close together are one circle with their number. The routes lie under them, also under a circle,
  and open with a tap. It moves when the filters change, not when a spot does, and shows whole routes.
- **Links** come from outside: only an address with `http` or `https` becomes one (`webAddress` in `src/ui/links.ts`), in
  a note too (`textParts`).
- **The widget** `explore.spots` counts those still to visit and lists the last saved.

## Adventures: trips and trails

`/adventures` (`src/adventures/`) is a year with its plans (below), and under it the owner's trips and trails that are under way or
finished, the latest first; `/trips`, its address before there were trails, leads there. The service `trips` keeps what the owner wrote and chose and puts the rest together from the activities and the photos:
one query brings a whole page. Both pages are outside the shell, so on a phone the map has the room.

### The package

What draws a trip, a trail and the lakes ridden around is in `packages/adventure-kit`, because the owner's site shows the same pages. The app takes it from the
folder (npm workspaces), the site as a packed file of a release.

- **It draws what it is given.** `TripView` and `TrailView` get the trip or trail, where its pictures are, a bar for the top, and `tools`: what only the
  owner has, null for everyone else. Their types name what is drawn and nothing more, so what only the owner may see can't be
  drawn by mistake; the app's own types have more and are given as they are. What is planned on a trail is such a thing: it is drawn only when
  the page gives it on its own (`planned`), as only the owner's does.
- **Lakes** (`…/lakes`) are drawn in kilometers, all at one scale and not as a map would: that makes lakes in the north larger. Both pages are a trail's page
  without its heights (`LakePage.tsx`), and their map is the one map (`LakesMap.tsx`): the ways around are its adventures, so an open one is dashed, and a lap that is touched
  is one more, in white, over the way that steps back. What was touched stays on the map until the page is scrolled on (`useStay`): near the end of a page
  another lake or lap is read than the one it went to. The list has a color and a lake's page another, and the site gives both its own.
- **The owner's part stays here**: the buttons below a day (`src/trips/dayTools.tsx`) and an outing (`src/trails/outingTools.tsx`), what the hub asks
  (`src/trails/Asked.tsx`), the forms and the picker, with their styles.
- **Pictures** are addresses to the package. `usePictures` (`src/ui/pictures.ts`) makes them of what the hub gives, a loaded file for a large one. On the owner's pages the viewer shows the photo itself (`whole`, loaded by `src/photos/original.ts`): that file
  tells where it was taken, so guests and the site never get it.
- **Small pictures** are never in an answer of the hub: 600 of them would be 17 MB, each time. `thumbnailPath` says where one is, and it is
  loaded when it comes near the screen (the package's `whenNear`), with the login, which an `<img>` can't give. So the package asks the app for an
  address it can draw (`Pictures.loadSmall`). An address never gets another picture and the service lets the browser keep it for a year, so
  the app and its service worker keep none beyond the open page. Everything that shows small ones takes them from `useOwnPictures`
  (`src/photos/useOwnPictures.ts`): the trips and trails with their maps, the picker, the photos' page, the cards, Explore. The viewer and the deck load those of
  the next photos ahead. Where one can't be loaded it is as if there were none. It is asked for again when it comes onto the screen the next time
  or the connection is back (`whenAgain`), a pin when the map is zoomed. Only guests have theirs in the copy they get, in Base64.
- **Videos** play in the viewer and in the deck (the package's `Video`) after a tap, never before. What plays is the clip the service photos makes
  of each. The owner's (`src/photos/video.ts`): the clip, else the file itself when this browser plays it (`canPlayType`, then a real try) and it has
  at most 100 MB, else the page waits for the clip while someone looks. One without a clip has it asked for at once in any case, as guests and
  visitors get nothing else. Bytes in the hub need the login, which a `<video>` can't give, so it is loaded as a whole, with its progress, and
  given up when one leaves. Guests and visitors of the site play from the address, which answers ranges, so only what is watched is loaded.

### Trips

`/trips/<id>` (`src/trips/`, and the package's `src/trip/`) is a trip: its days with notes, photos, numbers, weather with the wind, towns and summits, beside one map.

- **For a guest, too:** they get the same view without tools. `TripPage` is the owner's: it loads the trip and saves changes.
- **Sharing** (`ShareForm.tsx`) makes a link everyone can open, with or without the photos and the texts, and ends it. The guest's
  page (`trip.html`, `src/guest/`) is a build of its own (`vite.guest.config.ts`), served on a port of its own: on the public address
  there is nothing of this app but the trip's view. It takes no login and knows no GraphQL; `trips` gives it the copy for guests
  (`/trip/<address>/data`), which the view draws as it is. What `src/guest/` imports ends up in public: it
  must not bring other pages or the list of services along.
- **A guest of a planned trip sees its plan** (`GuestPlanPage.tsx`), also the page of each day (`/trip/<address>/day/<number>`), until the trip is over and something was done on it
  (`guestsSeePlan` in `src/trips/words.ts` says so in the form; the service decides). `planOf` in `copy.ts` makes the plan the page draws out of the copy: what a guest is not told, such as days off, is empty there.
  The pictures of the sights (`/sights`) and the GPX files (`/files/<name>`) are asked for when they are needed. A page that stayed open loads the plan again when somebody comes back to it.
- **Two layouts.** On a phone the map stays on top and the days go by under it; from 900 px the days are on the left and the
  map on the right. The strip with the heights has a part for each day and is the way to it.
- **A trip of one day is laid out as a trail** (`OneDay.tsx`, with the styles of `trail/trail.css`; `isOneDay` in `way.ts` says which one is). Nobody chooses it: the same trip with
  a second day looks as any other. In place of the stages it has the day by the clock of the place (`Clock.tsx`): when it set off, when the recording really ended
  (`endedAt`, as `durationSeconds` has no breaks in it), and the photos in between. The heights (`Climb.tsx`) have the first town at the start, the highest summit at the
  top, and below them the times there is room for, each the way to its moment. The moment that is read has a line on the heights and a dot on the map, where its first photo was taken
  (`alongMeters`); the mouse or the finger on the heights moves both. The map always shows the whole way, since a moment is only a place on it. Of summits near each other only the
  higher one has its name there. There is no number of a day, and no cover: its photo is among those of the day. What is not known is left out, down to a page with a name and
  photos. What the owner changes is done with the same tools as on other trips.
- **The day that is read** (`useReading.ts`) is the last one whose top is above a line in the window. The line goes to the bottom with
  the end of the page, else the last short days would never get their turn. The days passed on the way to one that was tapped don't count.
- **The map** (`showTrip` in `tripMap.ts`) shows every route in the color of its day (`dayColors.ts`; the day's number, sign and
  heights have it, too). The day that is read stands out, and so does the one the mouse is on, on the map or on the heights. A tap
  beside the routes shows the whole trip again and leads back to the top of the page, as on a trail. Numbers, summits and photos are elements over the
  map: numbers that would cover
  each other stand side by side, and photos close together are one with their number.
- **How far down** a trip and each day went (`elevationLossMeters`) stands beside the climb, and below it on a phone, where a row of numbers has no room for
  both. The hub works it out. While it does not know it nothing is said.
- **The buttons of a map** (the package's `MapFrame`, for a trip, a trail and a plan). One leads back to the whole trip, trail or day, and is there only while a part is
  read or the map was moved by hand. The last one lets the map fill the window: the map is in a `<dialog>` that stands in its place in the page until it is opened, so it stays the same map,
  lies over everything and keeps the focus. The page keeps the map's place and goes to the day that is tapped there. Back closes it as it closes the photos, which come over it. Whether it is
  open is known by the page (`useFullScreen`), as its map can be made again meanwhile: on a phone a day of a plan is another page with its own. That day takes the place of the step
  in the history, which is then added again. While it is open the layout stays, so a phone that is turned keeps its map as it was moved.
  A page that moves behind the map keeps the browser from scrolling it back (`history.scrollRestoration`), for that one step only.
- **Pictures.** The small ones (400 pixels) have addresses of their own ("Small pictures" above). A large one is a file, loaded when it comes near the
  screen, too, and kept while the page is open. Until the hub has it the small one stays.
- **The cover and the main photos** are two choices, made below a photo in the viewer. The cover is at the top of the page and changes no day. Each day can
  have a main photo (`mainPhotoId`): the large one on a wide screen, the first one of the row on a phone, where none is large. Without one the first
  landscape photo is large, else the first, and on a phone the order is that of time. An outing of a trail has one, too; the large photo of a chapter is that of the first of its
  outings with one. Neither choice makes the hub's suggestions chosen photos: while the photo is not among those shown, the choice waits. When that is so
  right after choosing (the hub suggests others by now, or they were chosen on another device), the page is loaded again and says so (`mainPhoto.ts`).
- **Changes** bring back only what they change: words without the days, other photos or dates with the whole trip. `keep` of `useKept`
  puts them into the answer the page has.
- **What lies over the page** (the package's `useOver`: the photos, the forms) adds a step to the browser's history, so the phone's Back closes
  it, and only what is on top of another. The picker's choice is saved however it is closed (`onClosed`), and a day's words that were not saved are
  there when its form opens again.
- **The picker** (`PhotoPicker.tsx`) shows a day's photos as a grid and as a deck (`PhotoDeck.tsx`, with Deck Kit's card): the ones nothing was said of yet,
  or the chosen ones once more, videos among them. What a swipe does is in `sorting.ts`; up shows the photo large (`PhotoCloseUp.tsx`, `src/ui/zoom.ts`) or plays the video (`VideoCloseUp.tsx`), and each choice offers its Undo for a moment. A photo passed over is remembered in the hub's preferences, one document
  a day (`photo-deck.<trip>.<day>`, or `photo-deck.<activity>` on a trail), so the deck goes on on any device. The deck loads the photos themselves, the one on top before
  all others and the next four before their turn, and lets go of those behind (`useNearPhotos.ts`). Chosen photos are saved (`useSaver.ts`, one day after the other) when the picker closes, when
  the next day comes, and when the phone turns to another app; a day opened again before that is done starts from what is on its way (`unsaved`). A suggestion
  that was gone through in a deck is saved as it is, or the hub would suggest others later.

### Planned trips

What is planned for a trip is asked for on its own (`src/plans/api.ts`): the year (`tripYear`) and a trip with its whole plan (`tripPlan`).
Times are minutes since midnight of their day and days are numbers, so a trip that is moved takes its plan along. A day is saved
whole with the `version` that was read; the code `CHANGED` says that somebody else saved it since. A day also has `versions`, the ways
it can go, and `chosen` is the place of the one that is the plan. Texts called rich are shown by `Rich` (`src/plans/text.tsx`), which lets only pages of the web
and calls to +digits become links.

- **The numbers of a trip in the year** (`YearTrip`) are what was planned, also once it is over, and none without a plan. What was done is told by the trip itself (`trip`).
- **The pictures of the sights** are most of a long plan, megabytes of it. They are a question of their own (`loadPlanPictures`), asked once a day with sights is opened.

`/trips/<id>` shows the plan until the trip is over, and what was done from then on (`src/plans/trip/TripPages.tsx`); `?view=done` and `?view=plan` show the other
one. A day of the plan is `/trips/<id>/day/<number>`. What was done is always told beside what was planned.

- **The page of a plan is `PlanView`**, for the owner and for guests. `PlanPage` gives it the owner's tools (`OwnersTools`) and the bar, and saves; without tools the to-dos are there to read, nothing leads into the hub, and
  another version of a day is only looked at until the next day is opened. So `PlanView` and what it imports ask the hub nothing: what does is in `PlanPage` and `hubFiles.ts`.
- **Both pages begin as a finished trip's** (`TripView` in the package): the title, when it is, the totals, the text. What is not settled is a to-do of the trip; the service keeps more than is shown here
  (`pack`, `log`, `ideas`, `open`), and the app does not ask for it.
- **One map** (`Stage.tsx`, `planMap.ts`) stays while the days change: beside the page from 900 px, between its parts on a phone. Its heights (`HeightsStrip.tsx`)
  are drawn here and not by the package, for the towns, the unpaved stretches and the marks along the way.
- **Along the way** (`along.ts`) is one list of the points of the way and the sights. A sight that is the same place as a point, by its name or within 60 m of one for sights, takes its place and keeps both kinds:
  without the sights it is that point again. A sight without a kilometer stands below the others. Every sign on the map is a button that leads to its item; what is hidden in the list has no sign. Signs are moved beside each other
  and beside the names of the stops on the way there (`apart.ts`), again at every zoom, so that none covers another. Only on a day with more than thirty of them does `nearSame` leave out those of one kind that are close to each other on the way.
  Opening hours are told for the weekday of the day (`road/opening.ts`), and as they came when they can't be read.
- **The travel around a day** (`drives.ts`) is dashed curves from stop to stop, each with an arrow: one color on the way there, another on the way back (`isBack`: to where the trip or the day began), in the list of resources too. They only say from where to where, whatever one
  travels with. A curve is never taken for a hike, and the link with all stops by their coordinates opens Google Maps, which knows the roads. `legsOf` bends each curve to the side where it crosses the hike and the other curves the least.
  The view is that of the hike or the ride: home is often an hour away, so the travel never widens it. Only a trip without any line shows its travel instead.
- **A day is told as its chosen version says** (`asChosen` in `words.ts`), and as the day itself where the version says nothing. Choosing one brings back the whole
  plan, because other days can go with it.
- **The owner changes little by hand**: the name, the dates and the sentence, the text about the trip when it has one, whether the dates are settled, ticks, the version of a day, days off that are approved, and
  whether the trip is on the site. Everything else is told to Claude, and an empty plan says so.
- **An outing on a trail** (`OnTrail.tsx`) has a plan as every trip, which says which stages it is for. Once something done on its days is part of the trail
  (`TrailOuting.tripId`, asked for with `loadTrailOutings`), its photos and notes are on the trail's page: then the plan stays what `/trips/<id>` shows,
  with what was done beside it, and what would lead to the page of photos leads to the trail. The trip keeps its page at `?view=done`, which leads to the trail from the days that
  are part of it. The plan leads there when that page has something of its own (`hasItsOwn` in `src/trips/words.ts`): a day's title, note or chosen photos, an activity that is not on
  the trail, a share, or a page on the owner's site, whose button is on the plan, too. When nothing of it became part, the trip has its page as any other.
- **A day on foot** (`HIKE`) is walked: by its own rule for the time the rest takes, with its own words.
- **How far down** a planned way goes is worked out here (`src/plans/loss.ts`), from its climb and the heights of its two ends, without what a ferry or a train
  goes up or down, and stands wherever the plan says the climb, but not in the year. A trip says it only when each of its days with a climb has heights.
- **GPX files** are those of the hub, as they were made for the bike computer or the watch; a way without one gets a file made of its line. The page of
  the trip lists each once with the days it is for, then the other files of the plan (`files.ts`). Those have a title, which may have no ending: it gets the one the file has in the hub.

**The year** (`src/plans/year/`, on `/adventures`, another one with `?year=2028`) is one answer, `tripYear`. What it counts and says is in `year.ts`, without React.

- **Days off** are the days the plan names (`daysOff`), also when one is on a weekend or a holiday: nothing is worked out. How many the owner
  has is asked for in place, once a year. Only what Christmas would take is counted from the calendar.
- **Public holidays** are Hungary's (`holidays.ts`), worked out for any year from the date of Easter.
- **The calendar** is small months: trips in their color, days off, days of work on the way, free weekends from today on, and paler where the dates are
  only a possibility or are other dates of a trip (`otherDates`). Moving a trip to those (`moveTrip` in `src/plans/move.ts`) keeps the old ones as its other dates. Only a trip that has not begun
  is offered other dates, and only those that have not begun either (`otherDatesOf`).
- **Next to do** has the to-dos of all trips that are not over, by date. A tick shows at once and is taken back when the hub did not keep it. The days off of all trips are one thing
  to ask for, ticked trip by trip. When a trip gets other dates the service takes the approval back, so they are asked for again.
- **Under way and finished** leaves out what is only planned, and the finished outings that became part of a trail, of any year: they are on the trail's page. The list of
  adventures does not say which those are, so the trails are asked (`loadTrailOutings`), and only when there is a finished trip with a plan. Until they answer such a trip is not shown;
  when they can't, it is.

### On the road

`/trips/<id>/today` (`src/plans/road/`) is the plan on the day itself: the one thing to know now, the times as late as they are, and what comes next on the way.
It is black on white with large text in any theme, for a phone in the sun, and has styles of its own (`usePageStyles`). The warnings of the day stand right below that one thing.

- **The sums are pure functions** of the day, the minute and what was chosen: `moment.ts` (which day and minute it is, sunset), `times.ts` (the times moved by the
  delay, what was missed, where one is), `places.ts` (the known places of a day), `way.ts` (the rest of the way, the way around), `opening.ts` and `card.ts` (what the card says). They know no clock of their own.
- **A time that does not wait never moves.** The latest time to leave for it is when one has to be there minus the way. Until then it takes up the delay, after that
  it is missed, with everything behind it. What comes before one that is still made is never later than it.
  Without a known way the page claims nothing and asks. A road that closes is not missed: one waits, or takes another version of the day.
- **The clocks are those of the day's time zone**, whatever the phone shows; the page names the zone when it is not the trip's or not the phone's. A day goes on after
  midnight while it has times then, until 5:00 at most.
- **Where one is** comes from known places (`places.ts`): the start of the way, the times at a kilometer, the kilometer the owner set at the moment they set it, and the end of the way at a time of arrival
  and at anything behind the way, such as the train home or dinner. Between two of them one is where the time is, after the last one on at the pace of the day, never back behind it. A set kilometer
  takes the place of all that was before it, and of a planned place nobody can reach from there in time. When the pace reaches the end and nothing says so, the page does not say that one is there: it
  asks for the kilometer, and what is ahead starts at the last known one.
- **The way begins** after the last train before it. Which trains those are is what the plan says (kilometers, the rest of the ride, home, the names of the towns at both ends, the way to the train, leaving, the
  arrival) and only then the clock: the way is on the side of the train where there is time for it. Without any of it a day starts at 8:30, or in time for its first kilometer when that is less than an hour away.
- **A plan with an arrival** (`endsThere`) ends its way there: a train or ferry before it may be in the middle of the ride, unless its name or the way to it says that it goes from the end.
- **The slider** sets the kilometer whenever it is let go, also where it stood: for the browser that is no change.
- **A delay** moves everything but trains and ferries, the start of the way too. It is said as long as it moves something. A train at the end of the ride counts as missed only with a kilometer of the last
  half hour, or one from which nobody could reach it.
- **Opening hours** are green only when it is surely open. The country of a day is not known (its time zone does not tell: trips to Hungary's neighbors keep Budapest's), so what a rule says of public holidays is
  written out, and on a holiday of Hungary the page says so on days by the clocks of Budapest, and no shop is green unless its hours say it is open on holidays.
  Easter Sunday and Whit Sunday count as such here (`shopHolidaysOf`), not in the year.
- **Phone numbers** (`callable` in `src/plans/text.tsx`) are called only when they can be read in one way: with a country or a 0 in front, or short as 112, and as long as numbers of that country are where that is known (`NATIONAL`).
  A 0 behind a country is a mistake, but not on Italy's landlines. Any white space or hyphen is one separator. Several whole ones in one field are as many calls, and so are two short ones.
  In a note (`numbersOf` in `src/plans/road/words.ts`) a number begins only with a + and its country, or is the whole 06 of Hungary. One separator at a time may stand in it; a slash or a dash with spaces ends it.
  Where it is known how long it is, it ends there. Elsewhere it is called only when nothing behind it can be the rest of it, or a count. Else it is shown as it is written, never a part of it. An amount (+2050, +10 000 Ft) is no number.
- **The plan** is loaded again each time the page is seen again; without a network the one that is there stays. Points come sorted by kilometer and departures by time
  (`src/plans/api.ts`): the hub keeps them as they were given.
- **What is chosen** (version, delay, kilometer) stays in the browser, one document a trip (`keeping.ts`), by the day. A version is kept by its name, and only until the plan itself chooses another one.

### Trails

`/trails/<id>` (`src/trails/`, and the package's `src/trail/`) is a long way done in many outings, in stages: how much of it is done, what comes next, and what was
done so far. It uses the trip page's photos, picker, map pins and reading, and measures nothing by itself: which parts
are done comes from the service.

- **The line** is drawn from a GPX file: the page puts it into the hub at `trips/trails/` and gives its id to the service. Each stage
  has points about 100 meters apart with a height each, so a point's number is its place in the stage (`way.ts`).
- **The hub asks, the owner answers.** Activities that were on the trail are `asked` about, those that most likely were about it at the
  top and the others folded at the end. Only a yes makes one an outing. An answer brings back everything but the line.
- **Chapters** (`chaptersOf`) are what is told together: a stage of several outings, or several stages of one. They stand in the
  order of the trail's stages, whenever they were done. A chapter has exactly the stages of one of its outings, so days that end in
  the middle of a stage don't join the whole trail into one.
- **The bar** below the percentage has a piece for each stage, as long as the stage is, filled where it is done.
- **What is planned** (`Trail.planned`, the outings not over yet) is a part of its own (`src/trails/Planned.tsx`) that leads to the plans. Their stages have stripes in the bar and the
  heights and a word in the list. An outing that was planned leads to its plan.
- **The heights** (`Strip.tsx`) of the whole trail are the way around the page, below the map on a phone and at the bottom of a wide
  screen. A stage without an outing has no chapter: the map goes there, and on a phone its row in the list comes into view.
- **What the page is about** (`Look` in `trailMap.ts`) is one state: a chapter, a stage without one, an activity that is asked about, or the whole trail.
  Reading changes it; between the chapters the map stays with what was chosen there.
- **The pace** (`paceOf`) draws on what was done so far, once the first outing is half a year ago.

### Lakes

`/lakes` (`src/lakes/`, and the package's `src/lakes/`) is the list of the lakes worth riding around, `/lakes/<id>` one of them with its laps. The service trips finds
the laps in the rides, each time it is asked; these pages find and measure nothing. They are outside the shell, as a trail's.

- **The list** has those that were ridden around with their numbers, and those still to ride with the note and the links of their place to visit
  (`Lake.spot`, from explore). Every lake leads to its page. At the end, folded, a lake can be taken off the list: it asks first, as what was said about its laps goes with it.
- **A lake** is "Around" and its name. A lap's time is cut to whole minutes (`lapHours`), not rounded as elsewhere. With the words of the lap that is touched (on the phone right below its bar) are its photos, chosen with the trip's picker (`what: 'lap'`; the hub suggests none), "Not a lap", and
  that it is not on the site. What was left out is at the end, folded, and can be taken back. An answer to either brings all laps with it, as another one may be the fastest then.
- **"Mark as been"** is there when a lake was ridden around and its place to visit is still an idea. It changes the place in explore: trips tells explore nothing.
- **Not here:** a new lake, its outline and its way, a lap the hub did not find, a lap's title and the reason why it does not count as the fastest. The
  owner tells an agent, which has tools for that.
- **On the site** the list and the page of a lake are two switches. The list has its title and second line in the same sheet (`ListSiteForm.tsx`), which says its address, always the same, before it is on the site. A lake has only its address
  to choose (`SiteForm`, `what: 'lake'`), and only with `hasPage`. Both say that a lap that starts at the owner's door shows where that is.

## The owner's site

The owner has a public site of their own, a repository of its own. What is on it is decided here (`src/site/`); the services make the copies
visitors get, and this app never reads those.

- **A trip or a trail** (`SiteForm.tsx`, beside sharing, which is another thing: each can be on alone). Before it is turned on the form says what
  visitors will see. Only photos the owner sees become the chosen ones: `showOnSite` is told which the page shows at that moment (`photosShown`), also
  when only something else is changed, and the page is loaded again after it (`useSite.ts`) and then shows what visitors see. When the service could not
  ask the others (`isPending`), what was changed is there, and the form says that the rest follows. A trail needs the name and the website of who made it. Every
  error code of the service has a sentence of this app (`words.ts`; a test reads the codes from the schema). A call without a usable
  answer may have been done all the same, so the page is loaded again after that, too; when it can't be, it says that nobody knows.
- **An address** comes from the service once the page is there. Before that the service only knows its end: the rest is the setting `SITE_HOST`, which
  reaches the app in `/config.json`.
- **A kit** (`KitSiteForm.tsx`, on its page) is shown below `/gear/`. The form says what visitors will see and what they never do; the service
  inventory leaves that out and makes its copy anew with every change, so the kit is loaded again only when putting it there or taking it off had no
  answer, as for a trip (`useKitSite`). While there is nothing in it that visitors may see (`isShown`), its page says so and why. "Only for me" is
  said of a line, so a thing can be private in one kit and seen in another: the form and, once the kit is there, its page warn of those
  (`privateElsewhere`).
- **The photo of a thing** is chosen on its page (`ItemPhoto.tsx`), for every kit at once; none is by itself. The form of a kit lists the things
  visitors see without one, each leading to its page. A choice without an answer may have been kept all the same, so the thing is loaded again after
  it; when it can't be, its page shows none as chosen and says that it is not known. A thing may be in no kit on the site, so its page says what is
  chosen, never that it is on the site.
- **The map** (`SiteMap.tsx`, at the end of Everything on `/map`) is one switch, though the routes are of the service activities and the places of
  explore. Each half is asked and switched on its own (`map.ts`). When only one could be switched the page says which, asks that one
  again, as it may have been done without an answer, and offers to do the rest or to take all of it off. A half that could not be asked counts as
  not known, never as off.
- **An activity** is kept off that map on its own page (`OffSite.tsx`). An adventure on the site still draws it. One that is deleted or cut at Garmin or Strava
  stays as the hub has it, so this switch is the only way to take it alone off the map; the map's sheet says so.
- **Nothing of it is in the guests' page**: neither code nor styles, which is why `site.css` is not in `styles.css` (`src/guest/imports.test.ts`
  lists what guests load).

## Wornways: the video editor

`/wornways` (`src/wornways/`) is the web app of [Wornways](https://github.com/tkotosz/wornways), full screen, with the hub's
activities as its only source. `?activity=<id>` opens it with one. Close goes back to the page it was opened from.

- **The app is a dependency, not a copy.** `@tkotosz/wornways-embed` holds the built app and `serveWornways`, the host's side
  of the conversation; every release of Wornways publishes the package on npm. Vite puts the app's files below `/wornways-app/`
  (`vite.config.ts`), and the page shows them in a frame. An update of Wornways is a new version of this dependency.
- **What it is given** (`api.ts`). The list has every activity with a route, by where it starts and ends (`Activity.ends`). A
  file is downloaded by its path, when an activity is chosen; the newest few are fetched ahead.
- **Two ways to make a video.** On the device, as on Wornways' site: the hub never sees that one. In the background: the
  editor's settings go to `renderVideo`, and the hub notifies the owner when the video is in Videos.
- **One version on both sides.** Videos look the same only with the same release of Wornways, so the background is off, and says
  why, while `library.wornwaysVersion` is not the package's version. Dependabot raises
  this dependency; the wornways service is raised by hand, and both are deployed together.
- **Kept in the browser:** the tracks read from the files. Logging out removes them.
- **Its own security policy** (`nginx/wornways-headers.inc.template`): only the app itself may show it in a frame.

## Base: the hub as a tower

`/base` (`src/base/`) draws the hub as a tower: a room per service, the event broker as its glowing core, masts for the
outside connections, and lights that travel along the wires when something happens. Like Daybreak it fills the screen,
and Close returns to Home. What it shows and what moves in it is what the hub tells; what is only acted out says that it is
simulated.

- **React stays outside.** `BasePage.tsx` renders the empty frame once. `startTower` (`tower.ts`) draws the tower as one SVG
  string, moves it, and returns the function that stops it: frames, timers, listeners and observers all end with it.
- **The hub is asked in one place** (`hub.ts`), for as long as the page is open: the journal's new events and the broker's queues
  every five seconds, how the services and connections are and what each room shows every minute, a room also soon after an
  event of its own (`poll.ts`; nothing while the page is hidden). The tower is a `Listener` of it. It starts with
  `nothingKnown` (`data.ts`): until the hub has said something, lamps are gray and signs are empty. A question that fails makes
  them so again; a number is never made up. Operations are named `Base…`.
- **An event** goes from the journal (`events.ts`), with what it was about looked up by its id (`describe.ts`: several in one
  question, the journal keeps no content), to `take` (`tower.ts`). At most six lights travel at a time and the others wait;
  routine events only make the core glow; more than fifty at once are history. New items of a source come with the plane
  (`sync.ts`), finished runs of rules are acted out in the workshop (`runs.ts`, `workshop.ts`), notifications ring the bell.
  RUN acts out the last real run again: Base never starts a rule.
- **A reading** (`Reading`, `reading.ts`) is what a room asks the hub and what it makes of the answer: its sign, what needs the
  owner, its details. Those of the building's parts are in `parts.ts`, a room's in its own file.
- **How a room is** (`health.ts`) is the worst of how its service is (the journal's `serviceStates`) and what its reading finds.
  A queue with messages that no running service reads is an issue too. **The details** (`dialogs.ts`) also show the journal's
  latest entries about a room and lead to its page; a mind opens Brain with that mind chosen.
- **The building is fixed, the rooms are not.** Roof, control room with the automations workshop, basement, walls, lifts and
  wires are always there. The rooms between them are a list: `buildingOf` (`layout.ts`) calculates the floors, wires, lift stops and
  the tower's height from it. A room takes a whole floor or half of one; beside a half one without a neighbor stands an empty room.
- **A room is one definition** (`RoomDefinition`, `room.ts`) in a file of its own: name, page, size, colors, drawing (`…Art`),
  its links for the map, and its drive (`…Drive`): what moves, what it does when something happens, what can be replayed. To add a
  room, write one and put it into the list in `rooms.ts`. What a room reaches of the tower around it is the type `Tower`; import it
  with `import type`, or the modules load in a circle.
- **A room that is not in the tower** gets no light and sends none: events for it end at the core, its own ones start there.
  What needs attention in it is still listed.
- **Edit rooms** (the pencil, `EditRooms.tsx`) adds, removes and moves rooms on a draft; Save writes it, Cancel drops it. The
  arrangement is a list of room keys, one for all devices, saved through the `preferences` API under `base.rooms`
  (`arrangement.ts`) and kept on the device too, so the tower is drawn at once. Without a saved one the tower has every room, in
  the order of `rooms.ts`; unknown rooms in it are dropped. If it cannot be read, Save stays off, so nothing is overwritten unread.
  Rooms are dragged with `useDragSort` (`src/ui/dragSort.ts`), as in Edit Home: the place is calculated from the pointer alone
  (`tileGrid.ts`), never from where the tiles are just now, which made them wobble.
- **The drawing uses seeded random numbers** (`svg.ts`), so it is the same picture every time. Each room starts from its own
  `seed`, so it looks the same wherever it stands; another call to `rand` or `pick` in it changes its random details drawn after that.
- **Texts are plain until they go into HTML**, where `escaped` (`svg.ts`) is called: names and titles come from outside. Only
  `why` of a `Health` and the names of masts are HTML already.
- **Trouble** can be looked at with `/base?core=down` (the broker is down) and `/base?automations=down`.
- **Styles** are the page's own (`src/ui/pageStyles.ts`), under `#base`. Where the logos come from is in `icons/README.md`.
- **The widget** `journal.base` is a still picture and asks for nothing. Page and widget count as Journal's: its events are what
  the tower shows.
- **The mock** (`mock/base.ts`) answers the `Base…` operations with an invented afternoon that goes on for as long as somebody
  looks, so the fixed answers the other pages are tested with stay as they are.
