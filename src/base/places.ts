import type { RoomKey } from './data.ts';

/** The services that have another name in the tower. Every other one is called what it is there too, whether it has a room or not. */
const ROOMS: Record<string, RoomKey> = { 'admin-mcp': 'agents', backup: 'backups', 'message-broker': 'core' };
export const roomOf = (service: string): RoomKey => ROOMS[service] ?? service;

/** Which room of the tower a kind of thing in Media is in. */
export const MEDIA_ROOMS: Record<string, RoomKey> = { MOVIE: 'cinema', SERIES: 'cinema', ANIME: 'anime', MANGA: 'anime', BOOK: 'library', GAME: 'gaming' };
