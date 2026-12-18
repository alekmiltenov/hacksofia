import { expect, it } from 'vitest';
import { listenPointer, steerPointer } from './heroPointer.js';

const FRAME = 1000 / 60;
const LEVEL = { active: true, x: 0, y: 0 };
const RIGHT = { active: true, x: 0.3, y: 0 };
const LEFT = { active: true, x: -0.3, y: 0 };

function createHero() {
  const f = { width: 400, height: 800, time: 0, pointer: { x: 0, y: 0, strength: 0 }, shift: { x: 0, y: 0 } };
  const input = { x: null, y: null, held: false, isSettling: false, targetX: 0, targetY: 0, speedX: 0, speedY: 0 };
  const hold = (tilt, ms, frame = FRAME) => {
    for (let time = 0; time < ms; time += frame) steerPointer(f, input, tilt, true, frame);
    return f.pointer.x;
  };
  return { f, input, hold };
}

// A hero at the page's top left, with the pointer listening on it
function createListeningHero() {
  const hero = createHero();
  const element = document.createElement('div');
  element.getBoundingClientRect = () => ({ left: 0, top: 0 });
  const pointer = listenPointer(element, hero.input, () => true);
  const send = (type, pointerType, x = 0, y = 0) => {
    const event = new MouseEvent(type, { clientX: x, clientY: y });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    element.dispatchEvent(event);
  };
  return { ...hero, pointer, send };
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

it('slides from where the tilt rolled it to a finger, instead of jumping', () => {
  const { send, hold } = createListeningHero();
  const rolled = hold(RIGHT, 500);
  send('pointerdown', 'touch', 40, 300);
  const firstFrame = hold(RIGHT, FRAME);
  expect(firstFrame).toBeLessThan(rolled);
  expect(firstFrame).toBeGreaterThan(rolled - 0.2 * (rolled - 40));
  expect(hold(RIGHT, 1000)).toBeCloseTo(40, 0);
});

it('slides all the way to a tapped place, then rolls on from rest', () => {
  const { f, input, send, hold } = createListeningHero();
  send('pointerdown', 'touch', 60, 200);
  hold(LEVEL, FRAME * 2);
  send('pointerup', 'touch', 60, 200);
  expect(f.pointer.x).toBeGreaterThan(100);
  while (input.isSettling) hold(RIGHT, FRAME);
  expect(Math.hypot(f.pointer.x - 60, f.pointer.y - 200)).toBeLessThan(1);
  expect(input.speedX).toBe(0);
  expect(hold(RIGHT, 500)).toBeGreaterThan(70);
});

it('still starts right under a mouse', () => {
  const { send, hold } = createListeningHero();
  hold(LEVEL, FRAME);
  send('pointermove', 'mouse', 30, 50);
  expect(hold(LEVEL, FRAME)).toBe(30);
});
