import { expect, it } from 'vitest';
import { steerPointer } from './heroPointer.js';

const FRAME = 1000 / 60;
const LEVEL = { active: true, x: 0, y: 0 };
const RIGHT = { active: true, x: 0.3, y: 0 };
const LEFT = { active: true, x: -0.3, y: 0 };

function createHero() {
  const f = { width: 400, height: 800, time: 0, pointer: { x: 0, y: 0, strength: 0 }, shift: { x: 0, y: 0 } };
  const input = { x: null, y: null, held: false, targetX: 0, targetY: 0, speedX: 0, speedY: 0 };
  const hold = (tilt, ms, frame = FRAME) => {
    for (let time = 0; time < ms; time += frame) steerPointer(f, input, tilt, true, frame);
    return f.pointer.x;
  };
  return { f, input, hold };
}

it('starts in the middle and stays there while the phone is level', () => {
  const { f, hold } = createHero();
  hold(LEVEL, 1000);
  expect(f.pointer).toMatchObject({ x: 200, y: 400 });
});

it('rolls on after the phone is level again, slower and slower', () => {
  const { hold } = createHero();
  const tilted = hold(RIGHT, 500);
  const first = hold(LEVEL, 300);
  const second = hold(LEVEL, 300);
  expect(first - tilted).toBeGreaterThan(10);
  expect(second).toBeGreaterThan(first);
  expect(second - first).toBeLessThan(first - tilted);
});

it('keeps its direction at first when tilted back, then turns around', () => {
  const { hold } = createHero();
  const tilted = hold(RIGHT, 500);
  const braking = hold(LEFT, 100);
  expect(braking).toBeGreaterThan(tilted);
  expect(hold(LEFT, 1000)).toBeLessThan(tilted);
});

it('bounces off the edge, then rests there while the tilt lasts', () => {
  const { input, hold } = createHero();
  while (input.speedX >= 0) hold(RIGHT, FRAME);
  expect(hold(RIGHT, FRAME)).toBeLessThan(360);
  expect(hold(RIGHT, 3000)).toBe(360);
  expect(hold(RIGHT, FRAME)).toBe(360);
});

it('rolls about as far at 30 fps as at 60', () => {
  const at60 = createHero().hold(RIGHT, 600);
  const at30 = createHero().hold(RIGHT, 600, FRAME * 2);
  expect(Math.abs(at60 - at30)).toBeLessThan(3);
});

it('follows the finger, and rolls from there without its old speed', () => {
  const { input, hold } = createHero();
  hold(RIGHT, 500);
  Object.assign(input, { held: true, targetX: 120, targetY: 300 });
  expect(hold(RIGHT, 2000)).toBeCloseTo(120);
  input.held = false;
  expect(hold(LEVEL, 500)).toBeCloseTo(120);
});

it('stays where the finger left it near an edge', () => {
  const { f, input, hold } = createHero();
  Object.assign(input, { held: true, targetX: 3, targetY: 796 });
  hold(LEVEL, 2000);
  input.held = false;
  hold(LEVEL, FRAME);
  expect(f.pointer.x).toBeCloseTo(3);
  expect(f.pointer.y).toBeCloseTo(796);
});
