import test from 'node:test';
import assert from 'node:assert/strict';
import { exercises, motions, muscles } from '../public/exercises.js';
import { build, TAKE_SIZE } from '../public/body.js';
import { infer } from '../public/infer.js';
import { toTake } from '../public/capture.js';

const numbers = value => typeof value === 'number' ? [value] : Array.isArray(value) ? value.flatMap(numbers) : [];
test('every exercise builds a valid figure through the whole repetition', () => {
  for (const item of exercises) {
    assert.ok(motions[item.motion], item.name);
    for (const m of [...item.primary, ...item.secondary]) assert.ok(muscles[m], `${item.name}: ${m}`);
    for (let i = 0; i < 8; i++) for (const part of build(item, i / 8)) assert.ok(numbers([part.a, part.b, part.r1, part.r2]).every(Number.isFinite), `${item.name} at ${i / 8}`);
  }
});
test('names lead to the right movement', () => {
  for (const [name, motion] of [['Barbell Bench Press', 'bench'], ['Jumping Jacks', 'jack'], ['Pull-ups', 'pullup'], ['Barbell back squat', 'squat']]) assert.equal(infer({ name }).motion, motion, name);
});

// A stand-in for the body tracker: a person raising both arms, `rep` seconds per repetition, after `rest` seconds of standing still.
function person({ rep, rest = 0, seconds, noise = 0 }) {
  let seed = 7; const jitter = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * noise, samples = [];
  for (let time = 0; time < seconds; time += 1 / 15) {
    const raise = time < rest ? 0 : (1 - Math.cos((time - rest) / rep * 2 * Math.PI)) / 2 * 2.4, p = Array.from({ length: 33 }, () => [0, .7, 0]);
    for (const s of [0, 1]) {
      const x = s ? -1 : 1, reach = r => [x * (.18 + Math.sin(raise) * r), .5 - Math.cos(raise) * r, 0];
      Object.assign(p, { [11 + s]: [x * .18, .5, 0], [13 + s]: reach(.28), [15 + s]: reach(.54), [23 + s]: [x * .1, 0, 0], [25 + s]: [x * .1, -.42, .01], [27 + s]: [x * .1, -.84, 0], [29 + s]: [x * .1, -.88, -.04], [31 + s]: [x * .1, -.88, .14] });
    }
    samples.push({ time, points: p.map(v => v.map(n => n + jitter())) });
  }
  return samples;
}
for (const [name, options] of Object.entries({ 'steady reps': { rep: 2, seconds: 9 }, 'an intro and fast reps': { rep: 1, rest: 3, seconds: 9 }, 'slow noisy reps': { rep: 3.4, rest: 1, seconds: 12, noise: .03 } })) test('capture finds one repetition in ' + name, () => {
  const { take, clean } = toTake(person(options));
  assert.ok(clean); assert.ok(Math.abs(take.seconds - options.rep) < .2, `found ${take.seconds}s, expected ${options.rep}s`);
  assert.ok(take.frames.every(f => f.length === TAKE_SIZE && f.every(v => Math.abs(v) <= 1.01)));
});
test('capture does not invent a repetition when the person stands still', () => { const r = toTake(person({ rep: 1, rest: 9, seconds: 8, noise: .002 })); assert.ok(r.still); assert.ok(!r.clean); });
