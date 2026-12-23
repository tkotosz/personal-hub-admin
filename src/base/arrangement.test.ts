import { expect, it } from 'vitest';
import { fromDocument, sameRooms, toDocument } from './arrangement.ts';
import { ROOMS } from './rooms.ts';

it('reads back what it saves', () => {
  const rooms = [ROOMS[3], ROOMS[0], ROOMS[7]];
  expect(sameRooms(fromDocument(toDocument(rooms))!, rooms)).toBe(true);
  expect(fromDocument(toDocument([]))).toEqual([]);
});

it('leaves out rooms it does not know and those named twice', () => {
  expect(fromDocument({ rooms: ['mail', 'ballroom', 'mail', 7, 'brain'] })!.map((room) => room.key)).toEqual(['mail', 'brain']);
});

it('is none when the document is no arrangement', () => {
  for (const document of [null, undefined, 'mail', {}, { rooms: 'mail' }]) expect(fromDocument(document)).toBeNull();
});
