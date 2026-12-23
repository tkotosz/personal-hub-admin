// The drawing's parts are found by id or class once it is on the page. They are all there: the code that looks for them drew them.

/** The first element of a selector; an SVG one unless said otherwise. */
export const $ = <T extends Element = SVGGraphicsElement>(selector: string): T => document.querySelector<T>(selector)!;
export const byId = <T extends Element = SVGGraphicsElement>(id: string): T => document.getElementById(id) as Element as T;
/** The first element of a selector inside another one. */
export const find = <T extends Element = SVGGraphicsElement>(parent: ParentNode, selector: string): T => parent.querySelector<T>(selector)!;
export const set = (el: Element, name: string, value: string | number) => el.setAttribute(name, String(value));
