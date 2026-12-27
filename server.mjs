// Zero-dependency local server. Node 20+.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { readdir, readFile, writeFile, rename, mkdir, stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { discover, fromVideo, parseLink, describeLink } from './lib/sources.mjs';
import { infer, motionNames, gearNames } from './public/infer.js';
import { muscles } from './public/exercises.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dirs = { public: path.join(root, 'public'), packs: path.join(root, 'packs'), music: path.join(root, 'music'), data: path.join(root, 'data') };
for (const line of (await readFile(path.join(root, '.env'), 'utf8').catch(() => '')).split('\n')) {
  const [, key, value] = /^\s*(\w+)\s*=\s*["']?(.*?)["']?\s*$/.exec(line) ?? [];
  if (value) process.env[key] ??= value;
}
const port = Number(process.env.PORT) || 4173;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac' };

// Finds exercise profiles (JSON with an id and a videos list) anywhere under packs/.
async function scanPacks(dir = dirs.packs, depth = 0) {
  if (depth > 5) return [];
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const url = file => '/packs/' + path.relative(dirs.packs, path.join(dir, file)).split(path.sep).map(encodeURIComponent).join('/');
  const found = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === '__MACOSX') continue;
    if (entry.isDirectory()) { found.push(...await scanPacks(path.join(dir, entry.name), depth + 1)); continue; }
    if (!entry.name.endsWith('.json')) continue;
    try {
      const p = JSON.parse(await readFile(path.join(dir, entry.name), 'utf8'));
      if (typeof p.id !== 'string' || !Array.isArray(p.videos)) continue;
      const image = entries.find(e => /\.(png|webp)$/.test(e.name));
      found.push({
        id: p.id, name: p.translations?.en?.name ?? p.id, steps: p.translations?.en?.steps ?? [],
        equipment: p.equipmentList ?? [p.equipment], pattern: p.movementPattern, level: p.difficulty,
        primary: p.muscles?.primary ?? [], secondary: p.muscles?.secondary ?? [],
        poster: image && url(image.name),
        videos: p.videos.filter(v => typeof v.file === 'string').map(v => ({ ...v, url: url(v.file) })),
      });
    } catch (error) { console.warn(`Skipped ${entry.name}: ${error.message}`); }
  }
  return found;
}

// Saved exercises and playlists live in one file, so they survive restarts and port changes.
const store = path.join(dirs.data, 'library.json');
const starters = [['37i9dQZF1DX76Wlfdnj7AP', 'Beast Mode'], ['37i9dQZF1DX70RN3TfWWJh', 'Workout']].map(([id, name]) => ({ ...pickLink(parseLink('https://open.spotify.com/playlist/' + id)), name }));
function pickLink({ id, service, embed, url, height }) { return { id, service, embed, url, height }; }
async function readLibrary() {
  const text = await readFile(store, 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  return text === null ? { exercises: [], playlists: starters } : JSON.parse(text);
}
let queue = Promise.resolve();
function changeLibrary(change) {
  const run = queue.then(async () => {
    const library = await readLibrary();
    change(library);
    await mkdir(dirs.data, { recursive: true });
    await writeFile(store + '.tmp', JSON.stringify(library, null, 2));
    await rename(store + '.tmp', store);
    return library;
  });
  queue = run.catch(() => {});
  return run;
}
const fail = (status, message) => Object.assign(new Error(message), { status });
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const texts = (value, count, max) => Array.isArray(value) ? value.map(v => text(v, max)).filter(Boolean).slice(0, count) : [];
const link = value => /^https:\/\//.test(value) ? text(value, 500) : undefined;
function cleanExercise(raw) {
  const name = text(raw?.name, 100), id = text(raw?.id, 120);
  if (!name || !/^(db|wger|yt|own)_[\w-]+$/.test(id)) throw fail(400, 'This exercise needs a name.');
  const motion = Object.hasOwn(motionNames, raw.motion) ? raw.motion : undefined;
  const known = list => texts(list, 12, 40).filter(m => Object.hasOwn(muscles, m));
  const take = cleanTake(raw.take);
  return { id, name, take, primary: known(raw.primary), secondary: known(raw.secondary), equipment: texts(raw.equipment, 8, 40), pattern: text(raw.pattern, 40) || undefined, level: text(raw.level, 40) || undefined,
    steps: texts(raw.steps, 20, 1200), motion, gear: (motion || take) && Object.hasOwn(gearNames, raw.gear) ? raw.gear : '', images: texts(raw.images, 2, 500).filter(link), poster: link(raw.poster),
    youtube: /^[\w-]{11}$/.test(raw.youtube) ? raw.youtube : undefined, clip: link(raw.clip),
    source: { name: text(raw.source?.name, 60), url: link(raw.source?.url), license: text(raw.source?.license, 60) || undefined, author: text(raw.source?.author, 120) || undefined } };
}
// A captured movement: a short list of poses, each 36 numbers between -1 and 1.
function cleanTake(raw) {
  if (!raw) return undefined;
  const frames = raw.frames, seconds = Number(raw.seconds);
  if (!Array.isArray(frames) || frames.length < 8 || frames.length > 90 || !(seconds >= .4 && seconds <= 12) || !frames.every(f => Array.isArray(f) && f.length === 36 && f.every(v => typeof v === 'number' && Math.abs(v) <= 1.01))) throw fail(400, 'The captured movement is not valid.');
  return { seconds, hold: raw.hold === 'hands' ? 'hands' : 'feet', bench: raw.bench === true, frames };
}
async function body(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw fail(415, 'Send JSON.');
  let data = '';
  for await (const chunk of req) { data += chunk; if (data.length > 3e5) throw fail(413, 'Too large.'); }
  try { return JSON.parse(data); } catch { throw fail(400, 'Invalid JSON.'); }
}
async function api(req, pathname, query) {
  const [, , area, kind, id] = pathname.split('/');
  if (req.method === 'GET') {
    if (area === 'packs') return scanPacks();
    if (area === 'library') return readLibrary();
    if (area === 'music') return (await readdir(dirs.music, { withFileTypes: true }).catch(() => []))
      .filter(f => f.isFile() && types[path.extname(f.name).toLowerCase()]?.startsWith('audio/')).map(f => ({ name: path.parse(f.name).name, url: '/music/' + encodeURIComponent(f.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (area === 'discover') return discover(kind, { q: text(query.get('q') ?? '', 120), muscle: query.get('muscle'), equipment: query.get('equipment'), level: query.get('level') }, dirs.data)
      .catch(error => { console.warn(`${kind}: ${error.message}`); throw fail(error.status === 404 ? 404 : 502, kind === 'youtube' && [400, 403].includes(error.status) ? 'YouTube refused the request. Check the API key and its daily limit.' : 'This source did not answer. Try again in a moment.'); });
    if (area === 'video') {
      const found = parseLink(query.get('url') ?? '');
      if (!found?.video) throw fail(400, 'That is not a YouTube video link.');
      const info = await describeLink(found).catch(() => { throw fail(404, 'YouTube could not find that video, or it is private.'); });
      const item = await fromVideo({ key: found.video, url: found.url, ...info }, dirs.data);
      return { ...item, ...infer(item) };
    }
  }
  if (area === 'library' && req.method === 'POST' && kind === 'exercises') {
    const item = cleanExercise(await body(req));
    await changeLibrary(l => { l.exercises = [item, ...l.exercises.filter(e => e.id !== item.id)]; });
    return item;
  }
  if (area === 'library' && req.method === 'POST' && kind === 'playlists') {
    const found = parseLink(text((await body(req))?.url, 500));
    if (!found) throw fail(400, 'Paste a Spotify, YouTube, SoundCloud or Apple Music link.');
    const info = await describeLink(found).catch(() => { throw fail(404, `${found.service} could not find that link, or it is private.`); });
    const saved = { ...pickLink(found), name: info.name };
    await changeLibrary(l => { l.playlists = [...l.playlists.filter(p => p.id !== saved.id), saved]; });
    return saved;
  }
  if (area === 'library' && req.method === 'DELETE' && ['exercises', 'playlists'].includes(kind) && id) {
    await changeLibrary(l => { l[kind] = l[kind].filter(e => e.id !== id); });
    return { ok: true };
  }
  throw fail(404, 'Not found');
}

// wger's openly licensed videos, passed through so the browser may read their pixels.
async function sendClip(address, req, res) {
  if (!/^https:\/\/wger\.de\/media\/exercise-video\/[\w/-]+\.(mp4|mov|webm)$/i.test(address ?? '')) return res.writeHead(400).end();
  const answer = await fetch(address, { headers: req.headers.range ? { Range: req.headers.range } : {}, redirect: 'error', signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!answer) return res.writeHead(502).end();
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' };
  for (const name of ['content-length', 'content-range']) if (answer.headers.get(name)) headers[name] = answer.headers.get(name);
  res.writeHead(answer.status, headers);
  if (!answer.body || req.method === 'HEAD') return res.end();
  Readable.fromWeb(answer.body).on('error', () => res.destroy()).pipe(res);
}

async function sendFile(req, res, base, relative) {
  const file = await realpath(path.join(base, relative));
  if (!file.startsWith(await realpath(base) + path.sep)) throw new Error('outside root');
  const info = await stat(file);
  if (!info.isFile()) throw new Error('not a file');
  const headers = { 'Content-Type': types[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  let start = 0, end = info.size - 1, status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) { // Safari refuses to play video without byte ranges.
    if (range[1]) { start = +range[1]; if (range[2]) end = Math.min(+range[2], end); }
    else start = Math.max(0, info.size - +range[2]);
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end(); return; }
    status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !info.size) return res.end();
  createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

http.createServer(async (req, res) => {
  try {
    // Only this machine's own pages may talk to the server, whatever site is open in another tab.
    const own = [`localhost:${port}`, `127.0.0.1:${port}`];
    if (!own.includes(req.headers.host) || (req.headers.origin && !own.some(host => req.headers.origin === 'http://' + host))) return res.writeHead(403).end();
    const url = new URL(req.url, 'http://localhost'), pathname = decodeURIComponent(url.pathname);
    if (pathname === '/api/clip') return await sendClip(url.searchParams.get('url'), req, res);
    if (pathname.startsWith('/api/')) {
      const [status, answer] = await api(req, pathname, url.searchParams).then(value => [200, value], error => {
        if (!error.status) console.error(error);
        return [error.status ?? 500, { error: error.status ? error.message : 'Something went wrong. See the terminal for details.' }];
      });
      res.writeHead(status, { 'Content-Type': types['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(answer));
    }
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    if (pathname.startsWith('/music/')) return await sendFile(req, res, dirs.music, pathname.slice(7));
    if (pathname.startsWith('/packs/')) return await sendFile(req, res, dirs.packs, pathname.slice(7));
    await sendFile(req, res, dirs.public, pathname === '/' ? 'index.html' : pathname.slice(1));
  } catch { if (!res.headersSent) res.writeHead(404); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Running at http://localhost:${port}`));
