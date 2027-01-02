import type { UserError } from '../api.ts';
import type { Kit, WholeKit } from '../kits/api.ts';
import type { OnSite, SitePage } from './api.ts';

/** What the forms of the owner's site say, and what a change makes of a trip, a trail or a lake: pure, so unit-tested. */

const SENTENCES: Record<string, string> = {
  NOT_FOUND: 'It is not in the hub any more.',
  INVALID_SLUG: 'An address has small letters, digits and single hyphens between them, at most 80.',
  SLUG_TAKEN: 'Another trip, trail or lake has this address, or had it before. Choose another one.',
  NOTHING_TO_SHOW: 'There is nothing to show yet: a day or a lap is on your site once it has been over for 24 hours, and a lap only while you keep none of its rides off your site’s map.',
  NO_SITE: 'The hub does not know your site: its address is not set (SITE_BASE_URL of the service trips).',
  NO_PAGE: 'This lake has no page of its own.',
  SOURCE_NEEDED: 'Say who made the trail, and give their website.',
  INVALID_SOURCE: 'Who made the trail needs a name of at most 120 characters and a website that starts with https://, without a user name or a password in it.',
};

const OF_A_KIT: Record<string, string> = {
  ...SENTENCES,
  SLUG_TAKEN: 'Another kit has this address, or had it before. Choose another one.',
  NOTHING_TO_SHOW: 'There is nothing in it that visitors may see: only things that are just for you, or that you no longer have.',
  NO_SITE: 'The hub does not know your site: its address is not set (SITE_BASE_URL of the service inventory).',
};

const OF_A_PHOTO: Record<string, string> = {
  NOT_FOUND: 'The thing or this photo of it is not in the hub any more.',
  NOT_A_PHOTO: 'This is none of its photos.',
};

/** An error of a service as a sentence for the owner; one this app does not know stays as it came. */
export const inWords = (error: UserError): UserError => ({ ...error, message: SENTENCES[error.code] ?? error.message });
export const kitInWords = (error: UserError): UserError => ({ ...error, message: OF_A_KIT[error.code] ?? error.message });
export const photoInWords = (error: UserError): UserError => ({ ...error, message: OF_A_PHOTO[error.code] ?? error.message });

/** The part of the site something is in. */
export type Folder = 'adventures' | 'gear';

/** What every address of a part of the site begins with. `host`: empty when the app was not told it. */
export function addressBefore(page: { url: string; slug: string } | null, host: string, folder: Folder): string {
  if (page !== null) return page.url.slice(0, page.url.length - page.slug.length);
  return `${host === '' ? '' : `https://${host}`}/${folder}/`;
}

/** The trip, trail or lake with what the service says of its place on the site now. */
export const withSite = <T extends OnSite>(adventure: T, site: SitePage | null): T =>
  site === null ? { ...adventure, site } : { ...adventure, site, siteSlug: site.slug, ...(site.source !== null && { siteSource: site.source }) };

/** What has notes that can be left out. A lake has only its address to choose: its line and its reasons are written to be read. */
type WithNotes = 'trip' | 'trail';
export type What = WithNotes | 'lake';

const OF_A_LAKE = [
  'The laps that have been over for 24 hours: their days, names and numbers. Later ones come by themselves once they are.',
  'The whole way of each lap. A lap that starts at your door shows where that is.',
  'Never a lap with a ride you keep off your site’s map, and never what you said was no lap.',
  'Its name, the line of text about it, and why a lap does not count as the fastest.',
  'The photos you chose for its laps, and where they were taken.',
  'What you change or rename later goes out by itself.',
];

/** What visitors will see, said before it is turned on. */
export const whatIsShown = (what: What): string[] => (what === 'lake' ? OF_A_LAKE : shownOf(what));
const shownOf = (what: WithNotes): string[] => [
  what === 'trip'
    ? 'The days that have been over for 24 hours. Later ones come by themselves once they are.'
    : 'The outings of days that have been over for 24 hours, and how far the trail is with them. Later ones come by themselves.',
  `Whole routes, from where they start to where they end, also of activities you keep off your site’s map. To keep one out, ${what === 'trip' ? 'take it out of the trip, where you edit its day' : 'say that it is not part of the trail'}.`,
  `Its name, ${what === 'trip' ? 'the titles of the days and the names of the activities' : 'the names of its stages and of the activities'}, with your notes or without.`,
  `The photos this page shows now${what === 'trip' ? ', what is written under them' : ''} and where they were taken. From then on they are the chosen ones: ${what === 'trip' ? 'a day' : 'an outing'} that comes later has no photos there until you choose some.`,
  'What you change or rename later goes out by itself.',
];

export const NOTES: Record<WithNotes, string> = {
  trip: 'The text about the trip and your notes of the days',
  trail: 'The text about the trail and your notes of the outings',
};

/** Said when the service trips could not ask the others while it was changed. */
export const STILL_TO_COME = 'What you changed here is on your site. The rest, such as new photos, follows by itself: activities, explore or photos did not answer just now.';

/** What is said of the notes while it is on the site: without them other words of the owner are still shown. */
export function notesText(what: WithNotes, withNotes: boolean): string {
  const notes = `${NOTES[what].charAt(0).toLowerCase()}${NOTES[what].slice(1)}`;
  if (withNotes) return `With ${notes}.`;
  const shown = what === 'trip' ? 'Its name, the titles of the days, the names of the activities and what is written under photos' : 'Its name and the names of its stages and of the activities';
  return `Without ${notes}. ${shown} are shown.`;
}

/**
 * For a call that may have been done although no usable answer came. `found`: its place on the site when the page was loaded again after
 * it, undefined when it could not be.
 */
export function withoutAnswer(message: string, wanted: 'show' | 'takeOff', found: object | null | undefined): string {
  const first = `There was no clear answer: ${message.replace(/\.$/, '')}.`;
  if (found === undefined) return first;
  if (wanted === 'takeOff') return `${first} ${found === null ? 'It is not on your site any more.' : 'It is still on your site.'}`;
  // a slow hub may be at it even now
  return `${first} ${found === null ? 'It is not on your site now, but may still come there: look again in a minute.' : 'It is on your site.'}`;
}

/** Said of a choice of the photo of a thing. It is for every kit, so it says nothing of whether a visitor sees the thing at all. */
export const photoChosen = (isChosen: boolean): string => (isChosen ? 'Visitors will see this photo where a kit on your site shows the thing.' : 'Visitors will see no photo of it.');
export const PHOTO_UNKNOWN = 'It is not known which photo is chosen for your site, as this thing could not be loaded again.';

/** What visitors will see of a kit, and what they never do. */
export const KIT_SHOWN = [
  'Its name, the text about it, its facts, variants, groups and bags, as they are written here.',
  'Of each thing its name, brand and model, how many, what it weighs and who says so, the sentence about it, its official page and the photo you chose for your site.',
  'The photos of it all packed, with the outlines of its bags. Pictures come a minute or two later.',
  'What you change later, in the kit or in a thing of it, goes out by itself.',
];
export const KIT_HIDDEN = [
  'What a thing cost, where it was bought, its serial number, its details, and where you keep it.',
  'Notes: neither those of a thing nor those of its line in the kit.',
  'Things that are only for you in this kit, and that there are any. What you no longer have is left out the same way.',
];

/** Why visitors do not see a kit that is on the site. */
export const whyNotShown = ({ describes }: Pick<Kit, 'describes'>): string =>
  `Visitors don’t see it now: ${describes === null ? 'all that is in it is only for you, or you no longer have it' : `it is about ${describes.name}, which you no longer have`}. It comes back by itself when that changes.`;

/** The things visitors can see in a kit without a photo chosen for them, each once. `hasPhotos`: there is one to choose. */
export function withoutSitePhoto({ describes, groups }: Pick<Kit, 'describes' | 'groups'>): { id: string; name: string; hasPhotos: boolean }[] {
  const lines = groups.flatMap((group) => group.lines).filter((line) => line.isTaken && !line.isPrivate);
  const things = [...(describes?.status === 'IN_USE' ? [describes] : []), ...lines.flatMap(({ item, name }) => (item === null ? [] : [{ ...item, name }]))];
  const once = new Map(things.map((thing) => [thing.id, thing]));
  return [...once.values()].filter((thing) => thing.sitePhoto === null).map(({ id, name, picture }) => ({ id, name, hasPhotos: picture !== null }));
}

/** Warns of things visitors see in a kit although the owner said somewhere else that they are private: each line says it for itself. */
export function privateText({ site, groups, privateElsewhere }: Pick<WholeKit, 'site' | 'groups' | 'privateElsewhere'>): string[] {
  const hidden = new Set(groups.flatMap((group) => group.lines).filter((line) => line.isPrivate).map((line) => line.item?.id));
  const say = (things: { name: string }[], where: string) => {
    const names = new Intl.ListFormat('en').format(things.map(({ name }) => name));
    return things.length === 0 ? [] : [`Visitors ${site === null ? 'will' : 'can'} see ${names} here, though ${things.length === 1 ? 'it is' : 'they are'} only for you in ${where}.`];
  };
  return [...say(privateElsewhere.filter(({ id }) => !hidden.has(id)), 'another kit'), ...say(privateElsewhere.filter(({ id }) => hidden.has(id)), 'another line of this kit')];
}
