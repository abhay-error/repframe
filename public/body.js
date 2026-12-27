// Poses the skeleton, then dresses it in muscles and equipment as a list of smooth shapes.
import { motions } from './exercises.js';
const rad = Math.PI / 180;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => add(a, b, -1);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const lerp = (a, b, k) => Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], k)) : typeof a === 'number' ? a + (b - a) * k : a;
const mirror = v => [-v[0], v[1], v[2]];
const square = (v, axis) => unit(add(v, axis, -dot(v, axis))); // the part of v at right angles to axis
const aim = ([pitch, out], side) => [Math.sin(out * rad) * side, -Math.cos(out * rad) * Math.cos(pitch * rad), Math.cos(out * rad) * Math.sin(pitch * rad)];
export const STEEL = 1, RUBBER = 2, PAD = 3, FRAME = 4;
const CAPSULE = 9, CYLINDER = 10, BOX = 11;
const UPPER = .29, FORE = .27, THIGH = .44, SHIN = .42;

function ik(from, to, l1, l2, pole) {
  const d = sub(to, from), len = Math.min(Math.hypot(...d), (l1 + l2) * .999), dir = unit(d);
  const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return [add(add(from, dir, along), square(pole, dir), high), add(from, dir, len)];
}

// A movement captured from video: 36 numbers per frame, the directions of the torso, hips line and ten limb segments.
export const TAKE_SIZE = 36;
function fromTake(take, phase) {
  const at = phase * take.frames.length, i = Math.floor(at) % take.frames.length, k = at - Math.floor(at);
  const row = lerp(take.frames[i], take.frames[(i + 1) % take.frames.length], k), v = n => unit(row.slice(n * 3, n * 3 + 3));
  const up = v(0), wide = square(v(1), up);
  return { up, wide, limbs: [0, 1].map(s => ({ upper: v(2 + s * 5), lower: v(3 + s * 5), thigh: v(4 + s * 5), shin: v(5 + s * 5), foot: v(6 + s * 5) })) };
}
export const motionOf = item => item.take ? { yaw: 35, time: item.take.seconds, anchor: item.take.hold === 'hands' ? [2.08, 0] : undefined } : motions[item.motion];

export function build(item, phase) {
  const motion = motionOf(item), pose = {}, take = item.take && fromTake(item.take, phase);
  if (take) Object.assign(pose, { p: [0, 0], lean: 0 });
  const k = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  if (!take) for (const key in motion.a) if (motion.a[key] !== undefined) pose[key] = lerp(motion.a[key], motion.b[key], k);
  const [gear, mode] = (item.gear || '').split(':');
  const prims = [], occluders = [];
  const tone = id => item.primary.includes(id) ? 1 : item.secondary.includes(id) ? 2 : 0;
  // flat: [direction, factor] squashes a round shape along one direction, as real muscles are.
  const put = (group, a, b, r1, r2, { muscle, blend = .03, flat, material = 0 } = {}) => {
    const axis = sub(b, a), long = Math.hypot(...axis) > 1e-4;
    const n = flat ? (long ? square(flat[0], unit(axis)) : unit(flat[0])) : [0, 0, 1];
    prims.push({ a, b, r1, r2, n, k: flat ? flat[1] : 1, tone: muscle ? tone(muscle) : 0, blend, material, group });
  };
  const shade = (a, b, r) => occluders.push({ a, b, r });

  const hip = [0, ...pose.p], up = take?.up ?? [0, Math.cos(pose.lean * rad), Math.sin(pose.lean * rad)], wideAxis = take?.wide ?? [1, 0, 0], front = cross(wideAxis, up);
  const on = (base, x, y, z) => add(add(add(base, wideAxis, x), up, y), front, z);
  const chest = on(hip, 0, .5, 0), body = (x, y, z) => on(hip, x, y, z);
  const barAt = !take && gear === 'bar' && { back: on(chest, 0, .055, -.125), front: on(chest, 0, .035, .125), hip: on(hip, 0, 0, .155) }[mode] || undefined;
  const holds = Boolean(gear);

  const sides = [1, -1].map(side => {
    const own = key => side < 0 && pose[key + 'L'] ? pose[key + 'L'] : pose[key];
    const place = key => side < 0 ? pose[key + 'L'] ?? mirror(pose[key]) : pose[key];
    const shoulder = on(chest, .182 * side, -.035 + (pose.lift ?? 0), -.008), hipJoint = on(hip, .092 * side, -.03, 0);
    let elbow, hand, knee, ankle, foot;
    if (take) {
      const limb = take.limbs[side > 0 ? 0 : 1];
      elbow = add(shoulder, limb.upper, UPPER); hand = add(elbow, limb.lower, FORE); knee = add(hipJoint, limb.thigh, THIGH); ankle = add(knee, limb.shin, SHIN);
      return { side, shoulder, elbow, hand, hipJoint, knee, ankle, foot: item.take.bench ? { dir: [limb.foot[0], 0, Math.max(.5, limb.foot[2])], sole: [0, -1, 0] } : { dir: limb.foot, sole: square(limb.shin, limb.foot) } };
    }
    if (pose.hw) [elbow, hand] = ik(shoulder, add(place('hw'), [0, .03, 0]), UPPER, FORE, [side * .8, .1, -.7]);
    else if (barAt) [elbow, hand] = ik(shoulder, add(barAt, [side * (mode === 'front' ? .21 : .36), 0, 0]), UPPER, FORE,
      mode === 'front' ? [side * .25, -.55, 1] : mode === 'hip' ? [side, 0, 0] : [side * .3, -1, -.4]);
    else if (item.motion === 'crunch') [elbow, hand] = ik(shoulder, body(side * .085, .7, -.03), UPPER, FORE, [side, 0, .2]);
    else { elbow = add(shoulder, aim(own('u'), side), UPPER); hand = add(elbow, aim(own('r'), side), FORE); }
    if (pose.f) {
      const at = place('f');
      [knee, ankle] = ik(hipJoint, at, THIGH, SHIN, [side * .25, .12, 1]);
      const raised = at[1] > .1 && at[1] <= .3;
      foot = pose.toes === 'down' ? { dir: [0, -.8, .6], sole: [0, -.6, -.8] } : at[1] > .3 && at[2] < 0 ? { dir: [0, -.1, -1], sole: [0, 1, -.1] }
        : at[1] > .3 ? { dir: [side * .12, 1, .25], sole: [0, -.25, 1] } : raised ? { dir: [side * .2, -.62, .78], sole: [0, -.78, -.62] } : { dir: [side * .24, 0, 1], sole: [0, -1, 0] };
    } else {
      knee = add(hipJoint, aim(own('t'), side), THIGH); ankle = add(knee, aim(own('s'), side), SHIN);
      foot = { dir: aim([own('s')[0] + 62, 3], side), sole: aim([own('s')[0] - 28, 3], side) };
    }
    return { side, shoulder, elbow, hand, hipJoint, knee, ankle, foot };
  });

  // Torso
  const muscle = (id, blend = .014, flat) => ({ muscle: id, blend, flat });
  put(0, body(-.05, .0, 0), body(.05, .0, 0), .096, .096, { flat: [front, 1.08] });
  put(0, body(0, .08, .004), body(0, .23, .002), .117, .126, { flat: [front, 1.32], blend: .05 });
  put(0, body(0, .27, .0), body(0, .4, -.004), .143, .15, { flat: [front, 1.42], blend: .06 });
  for (const x of [1, -1]) put(0, body(0, .5, -.012), body(x * .135, .462 + (pose.lift ?? 0), -.012), .052, .044, { blend: .05 });
  put(0, body(0, .48, -.012), body(0, .6, .008), .06, .054, { blend: .045 });
  // Head: skull, face, jaw, a hint of nose and ears
  put(0, body(0, .728, -.012), body(0, .732, .008), .085, .083, { flat: [wideAxis, 1.15], blend: .02 });
  put(0, body(0, .648, .032), body(0, .722, .014), .046, .078, { flat: [wideAxis, 1.12], blend: .06 });
  put(0, body(-.01, .642, .056), body(.01, .642, .056), .022, .022, { blend: .045 });
  put(0, body(0, .69, .09), body(0, .73, .082), .007, .004, { blend: .04 });
  put(0, body(0, .6, .01), body(0, .64, .0), .05, .052, { blend: .03 });
  shade(body(0, .02, 0), body(0, .4, 0), .1); shade(body(0, .7, 0), body(0, .73, 0), .08);
  for (const s of sides) {
    const x = s.side, lift = pose.lift ?? 0;
    put(0, body(x * .078, .7, -.006), body(x * .079, .718, -.012), .011, .014, { blend: .01, flat: [wideAxis, 1.7] });
    put(0, body(x * .03, .405, .062), body(x * .112, .43, .05), .062, .052, muscle('pecs', .012, [front, 1.45]));
    for (const [y, z, r] of [[.305, .08, .037], [.243, .084, .037], [.18, .083, .037]]) put(0, body(x * .029, y + .009, z), body(x * .036, y - .009, z - .002), r, r, muscle('abs', .008, [front, 1.75]));
    put(0, body(x * .024, .122, .08), body(x * .02, .06, .073), .03, .022, muscle('abs', .012, [front, 1.6]));
    put(0, body(x * .098, .1, .02), body(x * .112, .25, .028), .036, .042, muscle('obliques', .016, [wideAxis, 1.5]));
    put(0, body(x * .062, .15, -.052), body(x * .128, .385, -.045), .034, .064, muscle('lats', .014, [front, 1.5]));
    put(0, body(x * .028, .08, -.074), body(x * .034, .25, -.078), .034, .032, muscle('lower_back', .012, [front, 1.35]));
    put(0, body(x * .018, .26, -.086), body(x * .05, .37, -.084), .02, .036, muscle('traps_lower', .01, [front, 1.6]));
    put(0, body(x * .03, .415, -.082), body(x * .1, .452, -.068), .042, .038, muscle('traps_mid', .01, [front, 1.6]));
    put(0, body(x * .022, .6, -.022), body(x * .135, .488 + lift, -.02), .034, .036, muscle('traps_upper', .04));
    put(0, body(x * .068, -.005, -.05), body(x * .088, -.062, -.046), .078, .074, muscle('glutes', .016));
  }

  for (const s of sides) {
    const { side, shoulder, elbow, hand, hipJoint, knee, ankle, foot } = s;
    const arm = side > 0 ? 1 : 2, leg = side > 0 ? 3 : 4, low = 4; // lower limbs are groups 5 to 8
    const upper = unit(sub(elbow, shoulder)), lower = unit(sub(hand, elbow));
    // The bend plane tells which way a limb faces, so the biceps stays inside the elbow.
    const outward = v => dot(v, wideAxis) * side < 0 ? v.map(n => -n) : v;
    const inner = square(add(add(lower, upper, -dot(lower, upper)), front, .3), upper), lateral = outward(unit(cross(upper, inner)));
    const at = (a, b, t, n, d, m = [0, 0, 0], e = 0) => add(add(add(a, sub(b, a), t), n, d), m, e);
    const U = (t, n = 0, l = 0) => at(shoulder, elbow, t, inner, n, lateral, l), F = (t, n = 0, l = 0) => at(elbow, hand, t, wristFront, n, lateral, l);
    const wristFront = square(add(inner, upper, -.6), lower);
    put(arm, shoulder, elbow, .05, .036, { blend: .03 });
    put(arm, on(shoulder, side * -.004, .002, .022), U(.46, .012, .012), .05, .02, muscle('delts_front', .02));
    put(arm, on(shoulder, side * .012, .002, 0), U(.54, 0, .014), .054, .02, muscle('delts_lateral', .02));
    put(arm, on(shoulder, side * -.004, .0, -.024), U(.46, -.012, .012), .049, .02, muscle('delts_rear', .02));
    put(arm, U(.32, .016), U(.62, .024), .03, .037, muscle('biceps', .012)); put(arm, U(.62, .024), U(.94, .01), .037, .022, muscle('biceps', .012));
    put(arm, U(.2, -.018, .01), U(.55, -.024, .012), .034, .037, muscle('triceps', .012)); put(arm, U(.3, -.02, -.014), U(.72, -.018, -.008), .03, .026, muscle('triceps', .012)); put(arm, U(.7, -.018), U(.98, -.01), .025, .026, { blend: .02 });
    put(arm + low, elbow, hand, .036, .025, { blend: .03 });
    put(arm + low, F(.02, .006, .012), F(.55, .004, .008), .037, .024, muscle('forearms', .014)); put(arm + low, F(.05, -.004, -.012), F(.6, -.002, -.006), .035, .022, muscle('forearms', .014));

    // Hands: a fist around the equipment, flat on the floor, or relaxed
    const neutral = gear === 'dumbbells' && Math.abs(lower[1]) > .7 && !take && !['bench', 'incline', 'seatedPress', 'curl', 'fly', 'overhead'].includes(item.motion);
    const across = pose.hw ? [side, 0, 0] : square(gear === 'bell' || gear === 'parallel' || neutral ? front : wideAxis, lower);
    s.axis = across;
    const planted = Boolean(pose.hw) || item.motion === 'plank', reach = pose.hw ? [0, 0, 1] : lower;
    const palm = planted ? [0, -1, 0] : unit(cross(across, lower).map(v => v * (dot(cross(across, lower), wristFront) < 0 ? -1 : 1)));
    s.grip = barAt ? hand : add(add(hand, lower, .052), palm, .014);
    const H = (l, a, p) => add(add(add(barAt ? add(hand, lower, -.052) : hand, reach, l), across, a), palm, p);
    put(arm + low, H(.0, 0, 0), H(.055, 0, -.004), .024, .034, { flat: [palm, 1.75], blend: .024 });
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * .0185, len = [.95, 1, .96, .82][i];
      if (holds) { put(arm + low, H(.074, a, -.004), H(.08, a, .024), .0112, .0108, { blend: .007 }); put(arm + low, H(.08, a, .024), H(.05, a, .036), .0108, .0098, { blend: .007 }); }
      else { const curl = planted ? 0 : .02; put(arm + low, H(.074, a, 0), H(.074 + .042 * len, a * 1.1, curl * .5), .0108, .0098, { blend: .008 }); put(arm + low, H(.074 + .042 * len, a * 1.1, curl * .5), H(.074 + .078 * len, a * 1.12, curl * 1.6), .0098, .008, { blend: .006 }); }
    }
    const thumb = dot(across, wideAxis) * side >= 0 && !neutral ? -1 : 1;
    put(arm + low, H(.02, thumb * .024, .006), H(.055, thumb * (holds ? .034 : .05), holds ? .028 : .008), .014, .01, { blend: .014 });
    shade(shoulder, elbow, .038); shade(elbow, hand, .03);

    const thigh = unit(sub(knee, hipJoint)), shin = unit(sub(ankle, knee));
    const fore = square(add(add(shin, thigh, -dot(shin, thigh)).map(v => -v), front, .25), thigh), out = outward(unit(cross(thigh, fore)));
    const T = (t, n = 0, l = 0) => at(hipJoint, knee, t, fore, n, out, l);
    const shinFront = square(add(fore, thigh, -.0), shin), S = (t, n = 0, l = 0) => at(knee, ankle, t, shinFront, n, out, l);
    put(leg, hipJoint, knee, .084, .05, { blend: .04 });
    put(leg, T(.08, .03, .006), T(.86, .02, .002), .054, .034, muscle('quads', .016));
    put(leg, T(.14, .012, .036), T(.55, .012, .032), .056, .05, muscle('quads', .016)); put(leg, T(.55, .012, .032), T(.9, .014, .02), .05, .028, muscle('quads', .016));
    put(leg, T(.45, .014, -.03), T(.86, .016, -.024), .038, .035, muscle('quads', .016));
    put(leg, T(.04, -.006, -.034), T(.52, 0, -.03), .052, .032, muscle('adductors', .016));
    put(leg, T(.14, -.034, .02), T(.62, -.03, .02), .046, .036, muscle('hamstrings', .022)); put(leg, T(.62, -.03, .02), T(.98, -.014, .028), .036, .018, muscle('hamstrings', .012));
    put(leg, T(.14, -.034, -.022), T(.62, -.03, -.018), .044, .036, muscle('hamstrings', .022)); put(leg, T(.62, -.03, -.018), T(.98, -.014, -.024), .036, .017, muscle('hamstrings', .012));
    put(leg, T(.97, .014), T(1.0, .014), .04, .038, { blend: .035 });
    put(leg + low, knee, ankle, .047, .029, { blend: .04 });
    put(leg + low, S(.04, -.01, .012), S(.34, -.024, .017), .028, .037, muscle('calves', .022)); put(leg + low, S(.34, -.024, .017), S(.7, -.01, .006), .037, .02, muscle('calves', .014));
    put(leg + low, S(.04, -.01, -.012), S(.37, -.024, -.017), .028, .038, muscle('calves', .022)); put(leg + low, S(.37, -.024, -.017), S(.74, -.01, -.006), .038, .02, muscle('calves', .014));
    put(leg + low, S(.04, .006, .008), S(.75, .005, .003), .034, .022, { blend: .04 });
    const dir = square(foot.dir, unit(foot.sole)), sole = unit(foot.sole), wide = unit(cross(dir, sole)), big = dot(wide, wideAxis) * side > 0 ? -1 : 1;
    const P = (l, w, d) => add(add(add(ankle, dir, l), wide, w * big), sole, d);
    put(leg + low, P(-.028, 0, .03), P(-.02, 0, .036), .03, .03, { blend: .03 });
    put(leg + low, P(.01, 0, .004), P(.1, .004, .04), .034, .026, { blend: .035 });
    put(leg + low, P(.02, -.008, .044), P(.125, -.018, .05), .025, .021, { blend: .025, flat: [sole, 1.25] });
    put(leg + low, P(.125, .02, .05), P(.172, .017, .053), .021, .015, { blend: .014 });
    for (let i = 1; i < 5; i++) put(leg + low, P(.13 - i * .005, .018 - i * .0145, .053), P(.17 - i * .009, .017 - i * .0145, .055), .0125, .0105, { blend: .009 });
    shade(hipJoint, knee, .06); shade(knee, ankle, .035); shade(P(-.02, 0, .035), P(.15, 0, .045), .024);
  }
  prims.joints = sides.flatMap(s => [s.shoulder, s.hipJoint, s.elbow, s.knee]);

  // Equipment
  const rod = (a, b, r, material = STEEL) => put(CYLINDER, a, b, r, r, { material });
  const tube = (a, b, r, material = FRAME) => put(CAPSULE, a, b, r, r, { material });
  const slab = (a, b, half, thick, material) => put(BOX, a, b, half, thick, { material }); // always as wide as x
  const move = (c, axis, d) => add(c, axis, d);
  const plate = (c, axis, half, r) => {
    rod(move(c, axis, half), move(c, axis, -half), r, RUBBER);
    rod(move(c, axis, half * .72 + .006), move(c, axis, -half * .72 - .006), r * .72, FRAME);
    rod(move(c, axis, half + .005), move(c, axis, -half - .005), Math.min(.046, r * .3), STEEL);
  };
  const grips = sides.map(s => s.grip), mid = grips[0].map((v, i) => (v + grips[1][i]) / 2), across = take ? unit(sub(grips[0], grips[1])) : [1, 0, 0];
  const barbell = c => {
    const x = across; rod(move(c, x, .64), move(c, x, -.64), .0135);
    for (const e of [1, -1]) {
      rod(move(c, x, e * .63), move(c, x, e * .9), .0235); rod(move(c, x, e * .618), move(c, x, e * .634), .036);
      plate(move(c, x, e * .672), x, .027, .205); plate(move(c, x, e * .722), x, .017, .15);
      rod(move(c, x, e * .748), move(c, x, e * .775), .034, FRAME);
      shade(move(c, x, e * .65), move(c, x, e * .72), .14);
    }
  };
  const dumbbell = (c, axis, size = 1) => {
    rod(move(c, axis, .07 * size), move(c, axis, -.07 * size), .0145);
    for (const e of [1, -1]) { rod(move(c, axis, e * .064 * size), move(c, axis, e * .132 * size), .055 * size, RUBBER); rod(move(c, axis, e * .058 * size), move(c, axis, e * .137 * size), .034 * size, STEEL); }
    shade(move(c, axis, .11 * size), move(c, axis, -.11 * size), .045);
  };
  const pulley = (y, z, from) => { // a cable column facing the lifter
    tube([-.13, .02, z + .1], [-.13, 2.05, z + .1], .024); tube([.13, .02, z + .1], [.13, 2.05, z + .1], .024); tube([-.13, 2.05, z + .1], [.13, 2.05, z + .1], .024);
    slab([0, .02, z - .04], [0, .02, z + .24], .2, .018, FRAME); for (let i = 0; i < 6; i++) slab([0, .11 + i * .062, z + .06], [0, .11 + i * .062, z + .14], .095, .026, RUBBER);
    rod([-.02, y, z], [.02, y, z], .045, RUBBER); tube([0, y, z], [0, y, z + .1], .014, STEEL); tube([-.13, y, z + .1], [.13, y, z + .1], .018, STEEL); tube(from, [0, y, z], .0045, STEEL);
  };
  if (gear === 'bar' && mode !== 'cable') barbell(barAt ?? mid);
  else if (gear === 'bar') {
    rod(add(mid, [.36, 0, 0]), add(mid, [-.36, 0, 0]), .0135); for (const e of [1, -1]) tube(add(mid, [e * .36, 0, 0]), add(mid, [e * .56, -.07, 0]), .0145, RUBBER);
    tube(mid, [0, 2.12, .3], .0045, STEEL); rod([-.02, 2.12, .3], [.02, 2.12, .3], .045, RUBBER);
    tube([0, 2.16, .3], [0, 2.16, .98], .026); tube([0, .02, .98], [0, 2.16, .98], .03); slab([0, .02, .8], [0, .02, 1.14], .22, .018, FRAME); for (let i = 0; i < 6; i++) slab([0, .11 + i * .062, .94], [0, .11 + i * .062, 1.02], .1, .026, RUBBER);
  } else if (gear === 'dumbbells') sides.forEach(s => dumbbell(s.grip, s.axis));
  else if (gear === 'bell') dumbbell(mid, [0, 1, 0], 1.25);
  else if (gear === 'kettlebell') {
    const d = unit(sub(mid, chest)), c = move(mid, d, .135), x = [1, 0, 0];
    put(CAPSULE, c, move(c, d, .01), .092, .088, { material: RUBBER }); tube(move(mid, x, .045), move(mid, x, -.045), .0155, STEEL);
    for (const e of [1, -1]) tube(move(mid, x, e * .045), move(move(c, x, e * .055), d, -.05), .0155, STEEL); shade(c, move(c, d, .01), .08);
  } else if (gear === 'cable') { tube(move(mid, [1, 0, 0], .15), move(mid, [1, 0, 0], -.15), .0145, RUBBER); const [y, z] = { high: [1.98, .5], front: [.5, 1.05], face: [1.45, 1.05] }[mode]; pulley(y, z, mid); }
  if (take && !motion.anchor) { // stand on whatever is lowest in this frame
    const drop = Math.min(...prims.filter(q => q.group < 9).flatMap(q => [q.a[1] - q.r1, q.b[1] - q.r2])), lift = p => [p[0], p[1] - drop, p[2]];
    for (const q of [...prims, ...occluders]) { q.a = lift(q.a); q.b = lift(q.b); }
    prims.joints = prims.joints.map(lift);
  }
  if (take && item.take.bench) {
    const spot = prims[0].a.map((v, i) => (v + prims[0].b[i]) / 2), y = Math.max(.2, spot[1] - .135), z = spot[2] + .12;
    slab([0, y, z], [0, y, z - .98], .145, .036, PAD); shade([0, y, z], [0, y, z - .98], .1);
    for (const at of [z - .1, z - .88]) { tube([0, .03, at], [0, y - .05, at], .024); tube([-.19, .024, at], [.19, .024, at], .022); }
  }
  if (motion.anchor) {
    const shift = [0, motion.anchor[0] - mid[1], motion.anchor[1] - mid[2]], moved = p => add(p, shift);
    for (const q of [...prims, ...occluders]) { q.a = moved(q.a); q.b = moved(q.b); }
    prims.joints = prims.joints.map(moved);
    const g = moved(mid);
    if (gear === 'fixedbar') {
      rod(add(g, [.72, 0, 0]), add(g, [-.72, 0, 0]), .0165);
      for (const e of [1, -1]) { tube([e * .72, .03, g[2]], [e * .72, g[1] + .1, g[2]], .028); tube([e * .72, .03, g[2] - .38], [e * .72, .03, g[2] + .38], .026); rod([e * .72, g[1], g[2] - .034], [e * .72, g[1], g[2] + .034], .04, STEEL); }
    } else if (gear === 'parallel') grips.map(moved).forEach(p => {
      tube(add(p, [0, 0, .32]), add(p, [0, 0, -.32]), .0185, STEEL);
      for (const z of [.3, -.3]) tube(add(p, [0, -.02, z]), [p[0], .03, p[2] + z], .024); tube([p[0], .03, p[2] - .42], [p[0], .03, p[2] + .42], .024);
    });
  }
  if (motion.pad && !take) {
    const points = motion.pad;
    points.slice(1).forEach((end, i) => {
      const from = [0, ...points[i]], to = [0, ...end], d = unit(sub(to, from));
      const a = i ? move(from, d, .05) : from; slab(a, to, .145, .036, PAD); slab(move(move(a, square([0, -1, 0], d), .045), d, .04), move(move(to, square([0, -1, 0], d), .045), d, -.04), .035, .014, FRAME);
      shade(a, to, .1);
    });
    const [y0, z0] = points[0], [y1, z1] = points.length > 2 ? points[1] : points.at(-1), inset = Math.sign(z1 - z0) * Math.min(.08, Math.abs(z1 - z0) / 4);
    for (const [y, z] of [[y0, z0 + inset], [y1, z1 - inset]]) { tube([0, .03, z], [0, y - .06, z], .024); tube([-.19, .024, z], [.19, .024, z], .022); }
    if (points.length > 2) tube([0, points[2][0] - .22, points[2][1] + .06], [0, .1, z1 - .02], .02);
  }
  if (!take && ['legExtension', 'legCurl'].includes(item.motion)) { // the padded lever of the machine
    const [r, l] = sides, front_ = item.motion === 'legExtension' ? .062 : -.066, dir = unit(sub(r.ankle, r.knee));
    const side = square(front_ > 0 ? [0, .4, 1] : [0, 1, -.2], dir), n = front_ > 0 ? cross([1, 0, 0], dir) : cross(dir, [1, 0, 0]);
    const face = dot(n, side) < 0 && Math.abs(dot(dir, [0, 1, 0])) < .9 ? n.map(v => -v) : n, c = move(move(r.knee.map((v, i) => (v + l.knee[i]) / 2), dir, .35), face, Math.abs(front_));
    put(CYLINDER, move(c, [1, 0, 0], .2), move(c, [1, 0, 0], -.2), .042, .042, { material: PAD });
    for (const e of [1, -1]) { tube([e * .215, c[1], c[2]], [e * .215, r.knee[1], r.knee[2]], .017); rod([e * .2, r.knee[1], r.knee[2]], [e * .235, r.knee[1], r.knee[2]], .045, STEEL); }
  }
  prims.occluders = occluders;
  return prims;
}
