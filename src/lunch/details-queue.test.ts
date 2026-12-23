import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { DishDetails } from './core/types.ts';
import { createDetailsQueue, type DetailsAnswer } from './details-queue.ts';

/** A queue whose requests the test answers by hand. */
function handQueue() {
  const started: string[] = [];
  const answers: Record<string, DetailsAnswer | undefined> = {};
  let current: { resolve(details: DishDetails): void; reject(error: Error): void };
  const queue = createDetailsQueue(
    key => {
      started.push(key);
      return new Promise((resolve, reject) => {
        current = { resolve, reject };
      });
    },
    (key, answer) => (answers[key] = answer),
  );
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const succeed = async () => {
    current.resolve({ id: started.at(-1)!, kcal: 100 });
    await settle();
  };
  const fail = async () => {
    current.reject(new Error('no answer'));
    await settle();
  };
  return { queue, started, answers, succeed, fail };
}

test('dishes load one at a time, the cards on screen before the plan', async () => {
  const { queue, started, answers, succeed } = handQueue();
  queue.want('plan', ['p1', 'p2']);
  queue.want('cards', ['c1', 'c2']);
  assert.deepEqual(started, ['p1'], 'the first one had started');
  for (let index = 0; index < 4; index++) await succeed();
  assert.deepEqual(started, ['p1', 'c1', 'c2', 'p2']);
  assert.deepEqual(answers.c1, { id: 'c1', kcal: 100 });
});

test('what is no longer wanted is not requested, and nothing is requested twice', async () => {
  const { queue, started, answers, succeed } = handQueue();
  queue.want('cards', ['a', 'b', 'c']);
  queue.want('cards', []);
  await succeed();
  assert.deepEqual(started, ['a']);
  assert.ok(answers.a, 'the one that had started is still used');
  queue.want('cards', ['a', 'c']);
  await succeed();
  assert.deepEqual(started, ['a', 'c']);
});

test('a failed dish lets the others load, and loads again only when asked', async () => {
  const { queue, started, answers, succeed, fail } = handQueue();
  queue.want('cards', ['a', 'b']);
  await fail();
  await succeed();
  assert.equal(answers.a, 'failed');
  queue.want('cards', ['a']);
  assert.deepEqual(started, ['a', 'b']);
  queue.retry('a');
  assert.equal(answers.a, undefined, 'it shows as loading again');
  await succeed();
  assert.deepEqual(started, ['a', 'b', 'a']);
  assert.deepEqual(answers.a, { id: 'a', kcal: 100 });
});
