// Turns a person in a video into a looping 3D movement. Everything runs in this browser; only joint directions are kept.
import { add, sub, dot, cross, unit, TAKE_SIZE } from './body.js';
const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const FPS = 30, LIMIT = 12;
let loading;
// Now and then a browser leaves the tracker's script hanging, so an attempt that stalls is dropped and tried again.
const within = (work, seconds) => { let timer; return Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error('timed out')), seconds * 1000); })]).finally(() => clearTimeout(timer)); };
async function loaderScript(url) {
  const read = () => fetch(url, { signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); });
  return URL.createObjectURL(new Blob([await read().catch(read)], { type: 'text/javascript' }));
}
function tracker() {
  return loading ??= (async () => {
    const { PoseLandmarker, FilesetResolver } = await import(LIB + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(LIB + '/wasm');
    files.wasmLoaderPath = await loaderScript(files.wasmLoaderPath);
    const make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 });
    return within(make('GPU'), 60).catch(() => within(make('CPU'), 60));
  })().catch(error => { loading = undefined; console.error(error); throw new Error('The body tracker could not load. It needs an internet connection the first time.'); });
}
let clock = 0; // The tracker wants timestamps that only ever grow, across all captures.
function look(model, source, time, samples) {
  clock = Math.max(clock + 1, Math.round(performance.now()));
  const found = model.detectForVideo(source, clock), points = found.worldLandmarks?.[0];
  if (points) samples.push({ time, points: points.map(p => [p.x, -p.y, -p.z]), seen: points.map(p => p.visibility ?? 1) });
  return Boolean(points);
}

// Your own file or an openly licensed clip: step through it frame by frame.
export async function captureVideo(video, progress = () => {}) {
  progress('Loading the body tracker…', 0);
  const model = await tracker();
  if (video.readyState < 2) await new Promise((ok, no) => { video.addEventListener('loadeddata', ok, { once: true }); video.addEventListener('error', () => no(new Error('This video could not be opened.')), { once: true }); video.load(); });
  video.pause();
  const start = video.duration - video.currentTime > 1.5 ? video.currentTime : 0, end = Math.min(video.duration - .05, start + LIMIT), samples = [], rate = 15;
  const total = Math.floor((end - start) * rate);
  for (let i = 0; i <= total; i++) {
    await new Promise(done => { const timer = setTimeout(done, 1500); video.addEventListener('seeked', () => { clearTimeout(timer); done(); }, { once: true }); video.currentTime = start + i / rate + .001; });
    look(model, video, i / rate, samples);
    if (i % 3 === 0) { progress('Tracking the movement…', i / total); await new Promise(r => setTimeout(r)); }
  }
  return check(samples, total + 1);
}

// A YouTube player's pixels are off limits to a page, so the person shares this tab and we watch the player's area.
export async function captureTab(element, progress = () => {}, signal) {
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('This browser cannot share a tab. Use Chrome or Edge on a computer.');
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser', frameRate: 30 }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' })
    .catch(() => { throw new Error('Nothing was captured. Choose this tab when the browser asks what to share.'); });
  try {
    const [track] = stream.getVideoTracks();
    let cropped = false;
    if (window.CropTarget && track.cropTo) cropped = await track.cropTo(await CropTarget.fromElement(element)).then(() => true, () => false);
    const video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true, playsInline: true });
    await video.play();
    progress('Loading the body tracker…', 0);
    const model = await tracker(), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: false }), samples = [];
    const begin = performance.now(); let shots = 0, seconds = 0;
    while ((seconds = (performance.now() - begin) / 1000) < LIMIT && !signal?.aborted && track.readyState === 'live') {
      const scale = cropped ? 1 : video.videoWidth / innerWidth, box = element.getBoundingClientRect();
      const [x, y, w, h] = cropped ? [0, 0, video.videoWidth, video.videoHeight] : [box.x, box.y, box.width, box.height].map(v => v * scale);
      if (w > 0 && h > 0) {
        const shrink = Math.min(1, 720 / w); canvas.width = Math.round(w * shrink); canvas.height = Math.round(h * shrink);
        ctx.drawImage(video, x, y, w, h, 0, 0, canvas.width, canvas.height);
        shots++; const seen = look(model, canvas, seconds, samples);
        progress(seen ? 'Tracking the movement…' : 'Looking for a person. Is the video playing?', seconds / LIMIT);
      }
      await new Promise(r => setTimeout(r, 25));
    }
    return check(samples, shots);
  } finally { stream.getTracks().forEach(t => t.stop()); }
}
function check(samples, shots) {
  if (samples.length < 15 || samples.at(-1).time - samples[0].time < 1.2) throw new Error('No clear view of one person was found. Try a part where the whole body is visible.');
  if (samples.length < shots * .5) throw new Error('The person was out of view for most of the clip. Start at a point where the whole body stays visible.');
  return samples;
}

const flat = v => unit([v[0], 0, v[2]]);
const middle = (a, b) => a.map((v, i) => (v + b[i]) / 2);
function directions(p) { // MediaPipe landmark numbers: odd ones are the person's left
  const hips = middle(p[23], p[24]), chest = middle(p[11], p[12]), across = add(unit(sub(p[23], p[24])), unit(sub(p[11], p[12])));
  const limbs = [0, 1].map(s => [[11, 13], [13, 15], [23, 25], [25, 27], [29, 31]].map(([a, b]) => unit(sub(p[b + s], p[a + s]))));
  return [unit(sub(chest, hips)), unit(across), ...limbs.flat()].flat();
}
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const gap = (a, b) => Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length);
function swap(row) { // the same pose seen in a mirror
  const v = Array.from({ length: 12 }, (_, i) => [-row[i * 3], row[i * 3 + 1], row[i * 3 + 2]]);
  return [v[0], v[1].map(n => -n), ...v.slice(7), ...v.slice(2, 7)].flat();
}

function amplitude(rows) { // how far the body moves around its average pose
  const mean = rows[0].map((_, i) => rows.reduce((s, r) => s + r[i], 0) / rows.length);
  return Math.sqrt(rows.reduce((s, r) => s + gap(r, mean) ** 2, 0) / rows.length);
}
// One repetition is the shortest stretch that is followed by the same movement again. Intros and rests are skipped,
// because a stretch only counts when the body really moves in it.
function repetition(rows, spread) {
  const options = [];
  for (let lag = Math.round(FPS * .6); lag <= Math.min(FPS * 8, Math.floor(rows.length / 1.5)); lag++) {
    const sums = [0]; for (let i = 0; i + lag < rows.length; i++) sums.push(sums[i] + gap(rows[i], rows[i + lag]));
    const span = Math.min(lag, sums.length - 1); let best;
    const starts = Array.from({ length: Math.floor((sums.length - 1 - span) / 2) + 1 }, (_, i) => i * 2).map(start => ({ start, lag, off: (sums[start + span] - sums[start]) / span })).sort((a, b) => a.off - b.off);
    for (const option of starts) { if (best && option.off / spread > best.cost * 1.4) break; const moves = amplitude(rows.slice(option.start, option.start + lag)); if (moves < spread * .6) continue; const cost = option.off / moves; if (!best || cost < best.cost) best = { ...option, cost }; }
    if (best) options.push(best);
  }
  const least = Math.min(...options.map(o => o.cost)); if (!(least < .6)) return null;
  const first = options.findIndex(o => o.cost < least + .15); let pick = options[first]; // then settle into that dip's lowest point
  for (const o of options.slice(first)) { if (o.lag > pick.lag * 1.25) break; if (o.cost < pick.cost) pick = o; }
  return pick;
}

export function toTake(samples, { even = false, hold = 'feet' } = {}) {
  // Even timing, then smoothing: raw tracking jitters, most of all in depth.
  const first = samples[0].time, length = Math.floor((samples.at(-1).time - first) * FPS), raw = [];
  for (let i = 0, at = 0; i <= length; i++) {
    const time = first + i / FPS; while (at < samples.length - 2 && samples[at + 1].time < time) at++;
    const a = samples[at], b = samples[at + 1], k = Math.max(0, Math.min(1, (time - a.time) / (b.time - a.time || 1)));
    raw.push(a.points.map((p, j) => mix(p, b.points[j], k)));
  }
  const smooth = raw.map((_, i) => raw[i].map((_, j) => {
    const sum = [0, 0, 0]; let total = 0;
    for (let d = -6; d <= 6; d++) { const row = raw[i + d]; if (!row) continue; const w = Math.exp(-d * d / 9); total += w; for (let c = 0; c < 3; c++) sum[c] += row[j][c] * w; }
    return sum.map(v => v / total);
  }));
  // Turn the person to face the viewer, whichever side the video shows.
  let facing = [0, 0, 0];
  for (const p of smooth) { const wide = unit(sub(p[23], p[24])), up = unit(sub(middle(p[11], p[12]), middle(p[23], p[24]))), f = cross(wide, up); facing = add(facing, Math.abs(up[1]) > .5 ? f : up.map(v => v * Math.sign(f[1] || 1) * -1)); }
  facing = flat(facing); const turn = v => [v[0] * facing[2] - v[2] * facing[0], v[1], v[0] * facing[0] + v[2] * facing[2]];
  const turned = smooth.map(p => p.map(turn));
  // Cameras hide depth, so a standing person comes out leaning. While the legs are straight, the body must balance over the feet.
  const standing = turned.map(p => { const feet = middle(p[27], p[28]), body = middle(middle(p[11], p[12]), middle(p[23], p[24])), thigh = unit(sub(middle(p[25], p[26]), middle(p[23], p[24]))); return { straight: -thigh[1], lean: Math.atan2(body[2] - feet[2], body[1] - feet[1]) }; })
    .filter(s => s.straight > .8).sort((a, b) => b.straight - a.straight);
  const lean = standing.length > turned.length * .15 ? standing.slice(0, Math.ceil(standing.length / 3)).reduce((sum, s, _, all) => sum + s.lean / all.length, 0) : 0;
  const tilt = Math.max(-.5, Math.min(.5, lean)), c = Math.cos(tilt), n = Math.sin(tilt), level = ([x, y, z]) => [x, y * c + z * n, z * c - y * n];
  const lying = turned.filter(p => { const wide = unit(sub(p[23], p[24])), up = unit(sub(middle(p[11], p[12]), middle(p[23], p[24]))); return cross(wide, up)[1] > .6; }).length > turned.length * .6;
  const raised = turned.filter(p => middle(p[23], p[24])[1] - middle(p[27], p[28])[1] > .22).length > turned.length * .6;
  let rows = turned.map(p => directions(p.map(level)));
  if (lying && raised) { // On a bench the back is supported: a slight apparent slope is a depth error, a steep one is a real incline.
    const slope = rows.reduce((s, r) => s + r[1], 0) / rows.length;
    if (Math.abs(slope) < .45) rows = rows.map(r => [...unit([r[0], 0, r[2]]), ...r.slice(3)]);
  }
  if (even) rows = rows.map(row => mix(row, swap(row), .5));

  const spread = amplitude(rows), found = spread > .035 ? repetition(rows, spread) : null, clean = Boolean(found);
  const { start, lag } = found ?? { start: 0, lag: Math.min(rows.length - 1, FPS * 8) };
  const loop = rows.slice(start, start + lag), fade = Math.min(Math.round(lag * .2), 14); // ease the end back into the start
  for (let i = 0; i < fade; i++) { const k = (i + 1) / (fade + 1), before = rows[start - fade + i]; const into = before ?? loop[0]; loop[lag - fade + i] = mix(loop[lag - fade + i], into, before ? k : k * k); }
  const count = Math.max(12, Math.min(60, Math.round(lag / 3)));
  const frames = Array.from({ length: count }, (_, i) => { const at = i / count * lag, n = Math.floor(at); return mix(loop[n], loop[(n + 1) % lag], at - n).map(v => +v.toFixed(3)); });
  if (frames.some(f => f.length !== TAKE_SIZE || f.some(v => !Number.isFinite(v)))) throw new Error('The movement could not be read. Try another part of the video.');
  return { take: { seconds: +(lag / FPS).toFixed(2), hold, bench: lying && raised, frames }, clean, still: spread <= .035 };
}
