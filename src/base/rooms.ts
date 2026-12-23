import { activities } from './activities.ts';
import { anime } from './anime.ts';
import { bills } from './billing.ts';
import { brain } from './brain.ts';
import { cinema } from './cinema.ts';
import { gaming } from './gaming.ts';
import { inventory } from './inventory.ts';
import { library } from './library.ts';
import { mail } from './mailroom.ts';
import { morning } from './morning.ts';
import type { RoomDefinition } from './room.ts';

/** Every room there is, in the order of the tower nobody has arranged yet: from the top down, two half rooms side by side. */
export const ROOMS: RoomDefinition[] = [brain, activities, mail, morning, library, cinema, anime, gaming, bills, inventory];
