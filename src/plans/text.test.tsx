import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { callable, Rich, telAddress } from './text.tsx';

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

test('pairs with hyphens are one number, an area before a slash too', () => {
  const called = (phone: string) => callable(phone).map(({ address }) => address.slice(4));
  expect(['06-30-123-45-67', '+33-3-88-12-34-56', '01-99-00-12-34', '06 30/123-4567', '06 (30) 123 4567', '+385 98 11 22 333', '+39 0471 112233'].map(called)).toEqual([
    ['06301234567'], ['+33388123456'], ['0199001234'], ['06301234567'], ['06301234567'], ['+385981122333'], ['+390471112233'],
  ]);
});

test('two numbers in one are both there when each is a whole one, else none is', () => {
  const called = (phone: string) => callable(phone).map((one) => [one.phone, one.address]);
  expect(called('1818 / 1819')).toEqual([['1818', 'tel:1818'], ['1819', 'tel:1819']]);
  expect(called('112/911')).toEqual([['112', 'tel:112'], ['911', 'tel:911']]);
  expect(called('+36 30 123 4567 / 06 30 765 4321')).toEqual([['+36 30 123 4567', 'tel:+36301234567'], ['06 30 765 4321', 'tel:06307654321']]);
  expect(called('01 99 00 12 34, 01 99 00 12 35 or 01 99 00 12 36')).toHaveLength(3);
  for (const phone of ['+36 1 234 567/568', '+36 30 123 4567 / 765 4321', '06 1 234 5678/79', '01-99-00-12-34-36', '+33-1-99-00-12-34-35', '+36 1 234 5678-680', '+36 1 234 5678-5680']) expect(called(phone), phone).toEqual([]);
  // one address calls one number
  expect(telAddress('112/911')).toBeNull();
});

test('a 0 in brackets is left out only where it is known to be', () => {
  for (const phone of ['+39 (0)471 123456', '+39(0)471123456', '+39 (0471) 123456']) expect(telAddress(phone), phone).toBe('tel:+390471123456');
  for (const phone of ['0044 (0)20 7946 0958', '+36 (06) 30 123 4567', '+36 (06) 1 234 5678', '+49 (0151) 2345 2015']) expect(telAddress(phone), phone).toBeNull();
});

test('a number without its area or country is not called, and no half of one', () => {
  for (const phone of ['76/521-012', '30/123-4567', '123 4567', '521-012', '971/123-456', '971/12 34 56', '471/123456']) expect(callable(phone), phone).toEqual([]);
  expect(['112', '1818', '116 117'].map(telAddress)).toEqual(['tel:112', 'tel:1818', 'tel:116117']);
});

test('one number in groups is not several short ones', () => {
  for (const phone of ['600/123/456', '521/345', '521/3456', '112/911/155', '18 18', '18-18', '5 21']) expect(callable(phone), phone).toEqual([]);
  expect(['116 117', '116-117'].map(telAddress)).toEqual(['tel:116117', 'tel:116117']);
  expect(callable('116 117 / 116 123').map(({ address }) => address)).toEqual(['tel:116117', 'tel:116123']);
});

test('a 0 behind a country is a mistake, but not in Italy', () => {
  for (const phone of ['+385 098 123 456', '+385 051 123 456', '+43 0664 1234567', '+41 079 123 45 67', '+49 0151 2345678', '0049 0151 2345678', '+353 086 123 4567', '+36 06 30 123 4567', '+49 (0)0151 2345678']) expect(telAddress(phone), phone).toBeNull();
  expect(['+39 051 123456', '0039 051 123456', '+39 030 123456'].map(telAddress)).toEqual(['tel:+39051123456', 'tel:0039051123456', 'tel:+39030123456']);
});

test('the (0) of Italy is not clear before a 3: its mobile numbers have none', () => {
  for (const phone of ['+39 (0)335 1234567', '+39 (0) 335 1234567', '+39(0)3351234567', '0039 (0)335 1234567', '+39 0335 1234567', '+39 (0)30 123456']) expect(telAddress(phone), phone).toBeNull();
  expect(['+39 335 1234567', '+39 (0) 471 123456', '+49 (0) 151 2345678'].map(telAddress)).toEqual(['tel:+393351234567', 'tel:+390471123456', 'tel:+491512345678']);
});

test('a number is as long as those of its country', () => {
  const whole = [
    '+386 41 123 456', '+421 905 123 456', '+420 601 123 456', '+48 501 123 456', '+41 81 123 45 67', '+34 612 34 56 78', '+47 21 23 45 67', '+45 32 12 34 56', '+32 2 123 45 67', '+32 470 12 34 56', '+32 4 221 12 34', '+36 1 234 5678', '+36 30 123 4567',
    '+385 1 2345 678', '+385 98 123 456', '+385 98 1234 567', '+31 6 12345678', '+351 212 345 678', '+30 21 0123 4567', '+40 21 123 4567', '+44 20 7946 0958', '+1 202 555 0123', '+7 912 345 67 89', '+90 212 345 67 89',
  ];
  for (const phone of whole) expect(telAddress(phone), phone).toBe(`tel:${phone.replaceAll(' ', '')}`);
  for (const phone of ['+36 30 123 456', '+36 1 234 567', '+32 470 12 34 5', '+32 2 123 45 678', '+385 1 2345 6789', '+1 202 555 012', '+1 102 555 0123', '+1 0000 12000', '+44 20 7946 095', ...whole.map((phone) => `${phone} 24`)]) expect(telAddress(phone), phone).toBeNull();
  // how many there are is not known
  expect(['+43 664 123 456 7', '+49 89 12 34 56 7', '+353 86 123 4567'].map(telAddress)).toEqual(['tel:+436641234567', 'tel:+49891234567', 'tel:+353861234567']);
  for (const phone of ['+036 30 123 4567', '000 30 123 4567']) expect(telAddress(phone), phone).toBeNull();
});

test('all white space and every kind of hyphen is one separator', () => {
  for (const phone of ['+49 151 234  5678', '+49\u00a0151\u202f234\u20095678', '+49 151 234\u20115678', '+49 151 234 \u2010 5678', '+49 151 - 234 - 5678', '+49\u2212151\u2212234\u22125678', '\u202a+49 151 234 5678\u202c', '+49 151 234\n5678']) expect(telAddress(phone), phone).toBe('tel:+491512345678');
});

test('the end of a range is not dialed', () => {
  for (const phone of ['051 123 456-457', '051 123-456-457', '+36-74-12-34-56-58', '+385 51 123 456-457']) expect(callable(phone), phone).toEqual([]);
  expect(['051 123-456', '051/123-456', '0151 2345-2015'].map(telAddress)).toEqual(['tel:051123456', 'tel:051123456', 'tel:015123452015']);
});

test('nothing behind a number is part of it', () => {
  for (const phone of ['+36 30 123 4567 (8:00-16:00)', '+36 1 234 567 (8-16)', '+36 30 123 4567 (2027)', '+36 30 123 4567 9-17', '+36 30 123 4567 - 24/7', '+36 30 123 4567 2027']) expect(callable(phone), phone).toEqual([]);
});

test('a long text with half of a mark is read at once', () => {
  const started = performance.now();
  for (const text of ['['.repeat(20_000), '**'.repeat(20_000), `[a](${'('.repeat(20_000)}`, `[a](https://${'a'.repeat(20_000)}`, `[a](${'()'.repeat(10_000)}`]) html(text);
  expect(performance.now() - started).toBeLessThan(2000);
});
