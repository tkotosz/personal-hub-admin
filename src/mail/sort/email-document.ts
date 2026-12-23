/** Elements an email has no use for in the frame: they run, embed or lead away. The frame's own policy stops them too. */
const unwanted = 'script, noscript, base, meta, iframe, frame, frameset, object, embed, applet, portal, form > input[type="hidden"]';

/** Where a link of an email may lead. */
const safeLink = /^\s*(https?|mailto|tel):/i;

/** Whether the email would load pictures from the internet. */
export const hasRemoteImages = (html: string) => /<img[^>]+src\s*=\s*["']?https?:|url\(\s*["']?https?:/i.test(html);

/**
 * An email's HTML as the frame's body: its styles and content, and what the sender set on the body itself (a background, a
 * color). Links open outside the page. The parsing runs nothing and loads nothing.
 */
export function emailBody(html: string): { html: string; attributes: [string, string][] } {
  const email = new DOMParser().parseFromString(html, 'text/html');
  for (const element of email.querySelectorAll(unwanted)) element.remove();
  for (const element of email.querySelectorAll('*')) {
    for (const { name } of [...element.attributes]) if (/^on/i.test(name)) element.removeAttribute(name);
  }
  for (const link of email.querySelectorAll('[href]')) {
    if (link.localName === 'link') continue;
    if (!safeLink.test(link.getAttribute('href') ?? '')) link.removeAttribute('href');
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
  }
  const styles = [...email.head.querySelectorAll('style, link[rel~="stylesheet" i]')].map((element) => element.outerHTML).join('');
  return {
    html: styles + email.body.innerHTML,
    attributes: [...email.body.attributes].map(({ name, value }) => [name, value]),
  };
}
