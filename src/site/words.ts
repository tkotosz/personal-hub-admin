import type { UserError } from '../api.ts';
import type { OnSite, SitePage } from './api.ts';

/** What the forms of the owner's site say, and what a change makes of a trip or a trail: pure, so unit-tested. */

const SENTENCES: Record<string, string> = {
  NOT_FOUND: 'It is not in the hub any more.',
  INVALID_SLUG: 'An address has small letters, digits and single hyphens between them, at most 80.',
  SLUG_TAKEN: 'Another trip or trail has this address, or had it before. Choose another one.',
  NOTHING_TO_SHOW: 'There is nothing to show yet: a day is on your site once it has been over for 24 hours.',
  NO_SITE: 'The hub does not know your site: its address is not set (SITE_BASE_URL of the service trips).',
  SOURCE_NEEDED: 'Say who made the trail, and give their website.',
  INVALID_SOURCE: 'Who made the trail needs a name of at most 120 characters and a website that starts with https://, without a user name or a password in it.',
};

/** An error of the service as a sentence for the owner; one this app does not know stays as it came. */
export const inWords = (error: UserError): UserError => ({ ...error, message: SENTENCES[error.code] ?? error.message });

/** What every address of an adventure on the site begins with. `host`: empty when the app was not told it. */
export function addressBefore(page: SitePage | null, host: string): string {
  if (page !== null) return page.url.slice(0, page.url.length - page.slug.length);
  return `${host === '' ? '' : `https://${host}`}/adventures/`;
}

/** The trip or trail with what the service says of its place on the site now. */
export const withSite = <T extends OnSite>(adventure: T, site: SitePage | null): T =>
  site === null ? { ...adventure, site } : { ...adventure, site, siteSlug: site.slug, ...(site.source !== null && { siteSource: site.source }) };

type What = 'trip' | 'trail';

/** What visitors will see, said before it is turned on. */
export const whatIsShown = (what: What): string[] => [
  what === 'trip'
    ? 'The days that have been over for 24 hours. Later ones come by themselves once they are.'
    : 'The outings of days that have been over for 24 hours, and how far the trail is with them. Later ones come by themselves.',
  'Whole routes, from where they start to where they end.',
  `The photos this page shows now, what is written under them and where they were taken. From then on they are the chosen ones: ${what === 'trip' ? 'a day' : 'an outing'} that comes later has no photos there until you choose some.`,
  'What you change or rename later goes out by itself.',
];

export const NOTES: Record<What, string> = {
  trip: 'The text about the trip and your notes of the days',
  trail: 'The text about the trail and your notes of the outings',
};
