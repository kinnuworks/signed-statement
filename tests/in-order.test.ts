import { expect, it } from 'vitest';
import { InOrder } from '@/lib/in-order';

it('a cancelled turn’s late transcript is not taken by the next turn', () => {
  const order = new InOrder();
  order.stopped(); // cancelled while signing
  const mine = order.stopped(); // signed again, finished
  expect(order.arrived()).not.toBe(mine); // the cancelled one comes in late
  expect(order.arrived()).toBe(mine);
});

it('words on their way from a cancelled turn are not shown in the next one', () => {
  const order = new InOrder();
  order.stopped(); // cancelled while signing
  const mine = order.since(); // signing again
  expect(mine()).toBe(false); // the cancelled one is still being read
  order.arrived();
  expect(mine()).toBe(true);
  order.stopped(); // finished, being read
  expect(mine()).toBe(true);
  order.arrived();
  expect(mine()).toBe(false);
});
