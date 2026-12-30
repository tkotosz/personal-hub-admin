import { describe, expect, it } from 'vitest';
import { textParts, webAddress } from './links.ts';

describe('a link', () => {
  it('is only an address of the web', () => {
    expect(webAddress('https://example.com/a')).toBe('https://example.com/a');
    expect(webAddress('http://example.com')).toBe('http://example.com');
    for (const url of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'ftp://example.com', 'example.com', '']) expect(webAddress(url), url).toBeNull();
  });
});

describe('the addresses in a text', () => {
  const links = (text: string) => textParts(text).flatMap((part) => part.href ?? []);

  it('are apart from the rest, which stays as it is', () => {
    expect(textParts('See https://example.com/a?b=1#c\nand go.')).toEqual([
      { text: 'See ', href: null },
      { text: 'https://example.com/a?b=1#c', href: 'https://example.com/a?b=1#c' },
      { text: '\nand go.', href: null },
    ]);
    expect(textParts('No address.\n\nTwo lines.')).toEqual([{ text: 'No address.\n\nTwo lines.', href: null }]);
    expect(textParts('')).toEqual([]);
  });

  it('end before what ends the sentence', () => {
    for (const ending of ['.', ',', ')', '),', ').', '!', '?', ';', ']', '...', ' and on', '\n']) expect(links(`(It is on https://example.com/a${ending}`), ending).toEqual(['https://example.com/a']);
    expect(links('https://example.com/a, http://example.com/b.')).toEqual(['https://example.com/a', 'http://example.com/b']);
  });

  it('keep a bracket that was opened in them', () => {
    expect(links('https://example.com/Bell_(reef)')).toEqual(['https://example.com/Bell_(reef)']);
    expect(links('(https://example.com/Bell_(reef))')).toEqual(['https://example.com/Bell_(reef)']);
  });

  it('are only those of the web', () => {
    for (const text of ['javascript:alert(1)', 'ftp://example.com/a', 'www.example.com', 'data:text/html,x', 'https://', 'http://.', 'xhttps://example.com']) expect(links(text), text).toEqual([]);
  });

  it('put together are the text again', () => {
    const text = 'One (https://example.com/a), https:// two\r\nhttp://example.com.';
    expect(textParts(text).map((part) => part.text).join('')).toBe(text);
  });
});
