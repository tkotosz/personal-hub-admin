const COLORS = ['#fb923c', '#45c4e6', '#f06cb0', '#e3c02f', '#a48bff', '#62d96f', '#4aa8ff'];

/** The color a plan gives its trip, else always the same one for that trip, by its id. */
export const colorOf = (color: string | null | undefined, id: string): string => color ?? COLORS[[...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % COLORS.length];
