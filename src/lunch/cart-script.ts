import { cartLinkFragment, importOnTeletal } from './cart-shortcut.ts';

/** Where this app serves the script; a userscript add-on offers to install an address that ends like this. */
export const cartScriptPath = '/teletal-kosar.user.js';

export const tampermonkeyUrl = 'https://addons.mozilla.org/android/addon/tampermonkey/';

/**
 * The cart bookmark's code as a userscript, for a phone: Chrome on Android runs no bookmark on a page, Firefox runs
 * scripts through an add-on. It starts by itself on the weekly menu, and only when the address carries a plan. The
 * add-on looks for a higher version at the address the script was installed from.
 */
export function cartScript(version: string): string {
  return `// ==UserScript==
// @name         Teletál-kosár
// @namespace    talvalogato
// @version      ${version}
// @description  A Tálválogatóban választott ételeket a Teletál-kosárba teszi.
// @match        https://www.teletal.hu/etlap/*
// @grant        none
// @noframes
// ==/UserScript==
if (location.hash.startsWith(${JSON.stringify(cartLinkFragment)})) (${importOnTeletal.toString()})();
`;
}

/** A version that is higher for every later build, 2027.104.930 on January 4 at 9:30 UTC. */
export const scriptVersion = (built: Date) =>
  [
    built.getUTCFullYear(),
    (built.getUTCMonth() + 1) * 100 + built.getUTCDate(),
    built.getUTCHours() * 100 + built.getUTCMinutes(),
  ].join('.');

/**
 * Opens an address in Firefox from Chrome or from this app installed on the phone. A plain https intent works too, but
 * this one can only be Firefox's. Without Firefox, Android opens its page in the Play Store.
 */
export const firefoxUrl = (url: string) =>
  `intent://open?url=${encodeURIComponent(url)}#Intent;scheme=fenix;package=org.mozilla.firefox;end`;

export const isAndroid = () => /Android/i.test(navigator.userAgent);
