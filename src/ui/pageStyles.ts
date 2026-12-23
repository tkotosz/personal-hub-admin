import { useLayoutEffect } from 'react';

/**
 * Gives the page styles of its own while it is open: the app's are switched off and back on, and `css` takes their place.
 * Both style plain elements (`body`, `button`, `dialog`) and share class names, so neither may reach into the other. It
 * happens before the browser draws, so nothing flashes. The phone's status bar takes the page's color (`theme`).
 */
export function usePageStyles(css: string, theme: { light: string; dark: string }): void {
  useLayoutEffect(() => {
    const others = [...document.styleSheets].filter((sheet) => !sheet.disabled);
    for (const sheet of others) sheet.disabled = true;
    const own = document.createElement('style');
    own.textContent = css;
    document.head.append(own);

    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = bar?.content;
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const color = () => {
      if (bar) bar.content = dark.matches ? theme.dark : theme.light;
    };
    color();
    dark.addEventListener('change', color);
    return () => {
      dark.removeEventListener('change', color);
      if (bar && before !== undefined) bar.content = before;
      own.remove();
      for (const sheet of others) sheet.disabled = false;
    };
  }, [css, theme.light, theme.dark]);
}
