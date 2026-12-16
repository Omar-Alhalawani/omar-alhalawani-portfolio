import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cathodes, digitsEnabled } from '../src/lib/decoder.ts';
import { createCar, arm, advance, dial, guidance, inside, obstacles, distance } from '../src/lib/rover.ts';
import { instructions, selectTopics } from '../src/lib/chat/knowledge.ts';
import { featuredProjects, additionalProjects } from '../src/data/projects.ts';

test('Blackboard normal digits and minimized terms on all six don’t-cares', () => {
  assert.equal(digitsEnabled, '1110');
  assert.deepEqual(
    Array.from({ length: 16 }, (_, i) => cathodes(i)),
    [
      '0000001',
      '1001111',
      '0010010',
      '0000110',
      '1001100',
      '0100100',
      '0100000',
      '0001111',
      '0000000',
      '0000100',
      '0010010',
      '0000110',
      '1001100',
      '0100100',
      '0100000',
      '0001111',
    ]
  );
});
test('Grip requires alignment, including height, and a closing edge', () => {
  const car = createCar();
  dial(car, 'claw', 172);
  assert.equal(car.held, -1);
  advance(car, 1, 0, 0.56);
  assert.equal(car.held, -1);
  dial(car, 'claw', 0);
  dial(car, 'lift', 120);
  dial(car, 'claw', 180);
  assert.equal(car.held, -1);
  dial(car, 'claw', 0);
  dial(car, 'lift', 0);
  dial(car, 'claw', 150);
  assert.equal(car.held, 0);
  dial(car, 'base', 180);
  assert.equal(car.knobs.base, 0);
  dial(car, 'lift', 148);
  const old = { ...car.pieces[0] };
  advance(car, -1, -1, 0.44);
  assert.ok(distance(car.pieces[0], old) > 0.34);
  assert.equal(distance(car.pieces[0], arm(car)), 0);
  dial(car, 'base', 180);
  assert.ok(arm(car).inTray);
  dial(car, 'claw', 15);
  assert.equal(car.held, -1);
  assert.ok(car.pieces[0].stowed);
  advance(car, 1, 1, 0.38);
  assert.ok(inside(car, car.pieces[0]));
});
test('A release outside the tray falls, drive stops at boundaries and obstacles', () => {
  const car = createCar();
  advance(car, 1, 0, 0.57);
  dial(car, 'claw', 180);
  dial(car, 'lift', 166);
  dial(car, 'base', 90);
  dial(car, 'claw', 0);
  assert.equal(car.held, -1);
  assert.equal(car.pieces[0].stowed, false);
  assert.ok(advance(car, 0, 0, 0.04));
  assert.ok(!advance(car, 0, 0, 1));
  assert.equal(car.pieces[0].y, 0.18);
  advance(car, -1, 0, 12);
  assert.ok(car.blocked);
  assert.ok(car.x >= -4.27);
  advance(car, 1, 0, 0.2);
  assert.ok(!car.blocked);
  car.x = 2.8;
  car.z = -2.28;
  car.angle = Math.PI;
  advance(car, 1, 0, 3);
  assert.match(guidance(car), /blocked/);
  assert.ok(distance(car, obstacles[1]) >= 2.2);
});
test('All case IDs resolve once, and the assistant retrieves the promoted projects', () => {
  assert.equal(new Set(featuredProjects.map((p) => p.id)).size, 9);
  const record = additionalProjects.map((p) => p.title);
  for (const [id, term, key] of [
    ['robotic-car', 'potentiometer', 'rover'],
    ['simon-says', 'stealth', 'simon'],
    ['bcd-decoder', 'Blackboard', 'decoder'],
  ]) {
    const question = [{ role: 'user' as const, text: term }];
    assert.ok(selectTopics(question).includes(key));
    const p = featuredProjects.find((p) => p.id === id)!;
    assert.ok(!record.includes(p.title));
    assert.ok(p.source?.startsWith('https://github.com/Omar-Alhalawani/'));
    assert.ok(instructions(question).includes(p.source!));
    assert.ok(instructions(question).includes('/projects/' + p.id));
  }
});
