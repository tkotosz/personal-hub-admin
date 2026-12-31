/**
 * The days' colors, a week of them, then again from the first. Days next to each other are told apart easily, also by someone
 * who is colorblind, and every day has its number beside its color.
 */
const COLORS = ['#fb923c', '#4aa8ff', '#f06cb0', '#9fc63a', '#a48bff', '#e3c02f', '#2bbfae'];

export const dayColor = (number: number): string => COLORS[(number - 1) % COLORS.length];
/** For an element of a day: what it draws in `--day`. */
export const inDayColor = (number: number) => ({ '--day': dayColor(number) }) as React.CSSProperties;
