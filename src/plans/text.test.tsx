import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Rich, telAddress } from './text.tsx';

const html = (text: string) => renderToStaticMarkup(<Rich text={text} />);
const link = (href: string, words: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${words}</a>`;

test('links and bold words, in each other too, and the rest as it is', () => {
  expect(html('Plain text, 2 * 3 * 4.\nAnd a [note] (not a link).')).toBe('Plain text, 2 * 3 * 4.\nAnd a [note] (not a link).');
  expect(html('The **last** bus: [times](https://bus.example.com/a?b=1), daily.')).toBe(`The <b>last</b> bus: ${link('https://bus.example.com/a?b=1', 'times')}, daily.`);
  expect(html('**Call [the hut](https://hut.example.com) first**')).toBe(`<b>Call ${link('https://hut.example.com', 'the hut')} first</b>`);
  expect(html('[**Now**](http://hut.example.com)')).toBe(link('http://hut.example.com', '<b>Now</b>'));
  expect(html('[the bell](https://wiki.example.com/Bell_(reef)) rings')).toBe(`${link('https://wiki.example.com/Bell_(reef)', 'the bell')} rings`);
  expect(html('')).toBe('');
});

test('HTML stays text, and no other address becomes a link', () => {
  expect(html('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
  for (const address of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', '//example.com', '/trips', 'https:', 'https://', 'mailto:a@example.com', 'tel:+1;ext=2', 'tel:+33199001234,5']) {
    expect(html(`[words](${address})`), address).toBe('<span>words</span>');
  }
  expect(html('[words](https://example.com/"onclick="x)')).toBe(link('https://example.com/&quot;onclick=&quot;x', 'words'));
});

test('a phone number is called when nothing but digits is left of it', () => {
  expect(html('[Call](tel:+33199001234)')).toBe('<a href="tel:+33199001234">Call</a>');
  expect(telAddress('+33 1 99 00 12 34')).toBe('tel:+33199001234');
  for (const phone of ['+33 (0)1 99 00 12 34', '+33 (1) 99/001-234', '+33 1 99 00 1-234']) expect(telAddress(phone), phone).toBe('tel:+33199001234');
  expect(['112', '1818', '01 99 00 12 34', '(01) 99-001234'].map(telAddress)).toEqual(['tel:112', 'tel:1818', 'tel:0199001234', 'tel:0199001234']);
  for (const phone of ['', '+', '12', '+112', '+33199001234;wait=1', '+33 1 99 00 12 34/35', '01 99 00 12 34-36', '*21#', '+33 1 99 00 12 34 or 35']) expect(telAddress(phone), phone).toBeNull();
});

test('a long text with half of a mark is read at once', () => {
  const started = performance.now();
  for (const text of ['['.repeat(20_000), '**'.repeat(20_000), `[a](${'('.repeat(20_000)}`, `[a](https://${'a'.repeat(20_000)}`, `[a](${'()'.repeat(10_000)}`]) html(text);
  expect(performance.now() - started).toBeLessThan(2000);
});
