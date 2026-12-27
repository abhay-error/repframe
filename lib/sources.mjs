// Outside sources: two open exercise databases, Wikipedia, YouTube, and links to music players.
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { makeSearch, expand } from '../public/search.js';
import { infer } from '../public/infer.js';

const cache = new Map();
async function cached(key, minutes, load) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  cache.set(key, { value, until: Date.now() + minutes * 60000 });
  return value;
}
async function json(url, headers = {}) {
  const response = await fetch(url, { headers: { 'User-Agent': 'gym-render-local', ...headers }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Object.assign(new Error(`The source answered ${response.status}`), { status: response.status });
  return response.json();
}
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
const decode = text => String(text ?? '').replace(/&(#x?[\da-f]+|\w+);/gi, (all, code) => {
  if (entities[code]) return entities[code];
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : code[0] === '#' ? +code.slice(1) : NaN;
  return point > 0 && point < 0x110000 ? String.fromCodePoint(point) : all;
});
const plain = html => decode(String(html ?? '').replace(/<\/(li|p|div|h\d)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
  .split('\n').map(line => line.trim()).filter(Boolean);
const flat = (ids, map) => [...new Set((ids ?? []).flatMap(id => map[id] ?? []))];

// free-exercise-db: public domain. Downloaded once, then kept in data/ so it also works offline.
const dbMuscles = { abdominals: ['abs'], quadriceps: ['quads'], shoulders: ['delts_front', 'delts_lateral'], chest: ['pecs'], 'middle back': ['traps_mid'],
  'lower back': ['lower_back'], traps: ['traps_upper'], abductors: ['glutes'], hamstrings: ['hamstrings'], adductors: ['adductors'], biceps: ['biceps'],
  triceps: ['triceps'], calves: ['calves'], glutes: ['glutes'], lats: ['lats'], forearms: ['forearms'] };
const dbGear = { 'body only': 'bodyweight', kettlebells: 'kettlebell', bands: 'band', 'e-z curl bar': 'ez_bar', 'medicine ball': 'medicine_ball', 'exercise ball': 'exercise_ball', 'foam roll': 'foam_roller' };
const photos = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
let database;
const loadDatabase = dir => database ??= (async () => {
  const file = path.join(dir, 'free-exercise-db.json');
  const age = await stat(file).then(s => Date.now() - s.mtimeMs, () => Infinity);
  let rows;
  if (age > 30 * 864e5) {
    try {
      rows = await json('https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json');
      await mkdir(dir, { recursive: true });
      await writeFile(file, JSON.stringify(rows));
    } catch (error) { if (age === Infinity) throw error; }
  }
  rows ??= JSON.parse(await readFile(file, 'utf8'));
  const items = rows.map(row => ({
    id: 'db_' + row.id.replace(/[^\w-]/g, '_'), name: row.name, primary: flat(row.primaryMuscles, dbMuscles), secondary: flat(row.secondaryMuscles, dbMuscles),
    equipment: row.equipment ? [dbGear[row.equipment] ?? row.equipment.replaceAll(' ', '_')] : [], pattern: row.category.replaceAll(' ', '_'),
    level: row.level === 'expert' ? 'advanced' : row.level, steps: row.instructions, images: row.images.map(image => photos + image),
    source: { name: 'Free Exercise DB', url: 'https://github.com/yuhonas/free-exercise-db', license: 'Public domain' },
  }));
  return { items, search: makeSearch(items) };
})().catch(error => { database = undefined; throw error; });

// wger: open exercise wiki, CC-BY-SA, so author and licence travel with each entry.
const wgerMuscles = { 1: ['biceps'], 2: ['delts_front'], 3: ['obliques'], 4: ['pecs'], 5: ['triceps'], 6: ['abs'], 7: ['calves'], 8: ['glutes'], 9: ['traps_upper', 'traps_mid'],
  10: ['quads'], 11: ['hamstrings'], 12: ['lats'], 13: ['biceps'], 14: ['obliques'], 15: ['calves'], 16: ['lower_back'] };
const wgerGear = { 1: 'barbell', 2: 'ez_bar', 3: 'dumbbell', 4: 'mat', 5: 'exercise_ball', 6: 'pull_up_bar', 7: 'bodyweight', 8: 'bench', 9: 'bench', 10: 'kettlebell', 11: 'band', 12: 'cable' };
const https = url => typeof url === 'string' && url.startsWith('https://') ? url : undefined;
const wger = query => cached('wger ' + query, 720, async () => {
  const data = await json(`https://wger.de/api/v2/exerciseinfo/?${new URLSearchParams({ name__search: query, language__code: 'en', limit: 40 })}`);
  return data.results.flatMap(row => {
    const text = row.translations.find(t => t.language === 2);
    if (!text) return [];
    return [{ id: 'wger_' + row.id, name: decode(text.name), primary: flat(row.muscles.map(m => m.id), wgerMuscles), secondary: flat(row.muscles_secondary.map(m => m.id), wgerMuscles),
      equipment: flat(row.equipment.map(e => e.id), wgerGear), pattern: row.category?.name.toLowerCase(), steps: plain(text.description),
      images: row.images.map(i => https(i.image)).filter(Boolean).slice(0, 2), clip: https(row.videos?.[0]?.video),
      source: { name: 'wger', url: `https://wger.de/en/exercise/${row.id}/view/`, license: row.license?.short_name, author: row.license_author || undefined } }];
  });
});

const wikipedia = query => cached('wiki ' + query, 720, async () => {
  const data = await json('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: query + ' exercise strength training',
    gsrlimit: 6, prop: 'extracts|pageimages|info', exintro: 1, explaintext: 1, exchars: 220, exlimit: 6, pithumbsize: 320, inprop: 'url' }));
  return Object.values(data.query?.pages ?? {}).sort((a, b) => a.index - b.index)
    .map(page => ({ name: page.title, text: page.extract, image: https(page.thumbnail?.source), url: page.fullurl }));
});

// Google charges 100 of 10,000 free daily units per search, so answers are kept for a day.
const youtube = (query, type) => cached(`yt ${type} ${query}`, 1440, async () => {
  const headers = { 'X-goog-api-key': process.env.YOUTUBE_API_KEY };
  const api = 'https://www.googleapis.com/youtube/v3/';
  const found = await json(api + 'search?' + new URLSearchParams({ part: 'snippet', type, q: query, maxResults: 12, safeSearch: 'strict', ...(type === 'video' && { videoEmbeddable: 'true' }) }), headers);
  const rows = found.items.filter(item => item.id.videoId || item.id.playlistId);
  const details = new Map();
  if (type === 'video' && rows.length) {
    const more = await json(api + 'videos?' + new URLSearchParams({ part: 'contentDetails,statistics', id: rows.map(r => r.id.videoId).join() }), headers).catch(() => ({ items: [] }));
    for (const item of more.items) details.set(item.id, item);
  }
  return rows.map(({ id, snippet }) => {
    const key = id.videoId ?? id.playlistId, extra = details.get(key);
    const [, h, m, s] = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(extra?.contentDetails.duration ?? '') ?? [];
    return { key, name: decode(snippet.title), channel: decode(snippet.channelTitle), image: https(snippet.thumbnails?.medium?.url),
      seconds: extra && (+h || 0) * 3600 + (+m || 0) * 60 + (+s || 0), views: extra && +extra.statistics?.viewCount || undefined,
      url: id.videoId ? 'https://www.youtube.com/watch?v=' + key : 'https://www.youtube.com/playlist?list=' + key };
  });
});

// A video title becomes an exercise: guess the movement, then borrow its details from the closest database entry.
export async function fromVideo(video, dir) {
  const name = video.name.replace(/[|–—•].*$|\((?!.*\bsquat).*?\)|\[.*?\]|#\w+/g, ' ').replace(/^\s*the\s+/i, '').replace(/^\s*how (to|do you) (do|perform)?( an?| the)?/i, ' ')
    .replace(/\b(proper|perfect|correct) form\b|\btutorial\b|\bfor beginners\b/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || video.name.slice(0, 80);
  const guess = infer({ name, primary: [], equipment: [] });
  const near = await loadDatabase(dir).then(db => db.search(name)[0], () => undefined);
  return { id: 'yt_' + video.key, name: name[0].toUpperCase() + name.slice(1), primary: near?.primary ?? guess.primary, secondary: near?.secondary ?? [], equipment: near?.equipment ?? [],
    pattern: near?.pattern, level: near?.level, steps: near?.steps ?? [], images: [], youtube: video.key, thumb: video.image,
    source: { name: 'YouTube', url: video.url, author: video.channel }, borrowed: near?.name, seconds: video.seconds, views: video.views };
}

export async function discover(source, { q, muscle, equipment, level }, dir) {
  const query = expand(q);
  const fits = item => (!muscle || item.primary.includes(muscle)) && (!equipment || item.equipment.includes(equipment)) && (!level || item.level === level);
  if (source === 'database') {
    const found = (await loadDatabase(dir)).search(q).filter(fits);
    return { total: found.length, items: found.slice(0, 60).map(item => ({ ...item, ...infer(item) })) };
  }
  if (!query) return { items: [] };
  if (source === 'wger') { const items = (await wger(query)).filter(item => fits({ ...item, level })); return { items: items.map(item => ({ ...item, ...infer(item) })) }; }
  if (source === 'wikipedia') return { items: await wikipedia(query) };
  if (source === 'youtube') {
    if (!process.env.YOUTUBE_API_KEY) return { needsKey: true, items: [] };
    const words = [query, equipment?.replaceAll('_', ' '), level, /exercise|form|workout/i.test(query) ? '' : 'exercise form'].filter(Boolean).join(' ');
    const items = await Promise.all((await youtube(words, 'video')).map(v => fromVideo(v, dir)));
    return { items: items.map(item => ({ ...item, ...infer(item) })) };
  }
  if (source === 'playlists') return process.env.YOUTUBE_API_KEY ? { items: await youtube(query + ' workout music', 'playlist') } : { needsKey: true, items: [] };
  throw Object.assign(new Error('Unknown source'), { status: 404 });
}

// Turns a pasted link into a player address built only from checked ids, never from the raw link.
export function parseLink(text) {
  let url;
  try { url = new URL(/^https?:/i.test(text.trim()) ? text.trim() : 'https://' + text.trim()); } catch { return; }
  const host = url.hostname.replace(/^(www|m)\./, ''), parts = url.pathname.split('/').filter(Boolean);
  if (host === 'open.spotify.com') {
    const [, type, id] = /(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]{22})(?:\/|$)/.exec(url.pathname) ?? [];
    if (id) return { service: 'Spotify', id: `sp_${id}`, embed: `https://open.spotify.com/embed/${type}/${id}`, url: `https://open.spotify.com/${type}/${id}`, height: 352, oembed: 'https://open.spotify.com/oembed?url=' };
  }
  if (['youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) {
    const list = url.searchParams.get('list'), video = host === 'youtu.be' ? parts[0] : ['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1] : url.searchParams.get('v');
    const oembed = 'https://www.youtube.com/oembed?format=json&url=';
    if (/^[\w-]{11}$/.test(video ?? '') && !/^(PL|OLAK|RDCLAK|UU|FL)/.test(list ?? '')) return { service: 'YouTube', id: `yt_${video}`, video, embed: `https://www.youtube-nocookie.com/embed/${video}`, url: `https://www.youtube.com/watch?v=${video}`, height: 220, oembed };
    if (/^[\w-]{12,64}$/.test(list ?? '')) return { service: 'YouTube', id: `yl_${list}`, embed: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, url: `https://www.youtube.com/playlist?list=${list}`, height: 220, oembed };
  }
  if (host === 'soundcloud.com' && parts.length >= 2 && parts.length <= 3 && parts.every(p => /^[\w-]+$/.test(p))) {
    const clean = 'https://soundcloud.com/' + parts.join('/');
    return { service: 'SoundCloud', id: 'sc_' + parts.join('_'), embed: 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(clean), url: clean, height: 300, oembed: 'https://soundcloud.com/oembed?format=json&url=' };
  }
  if (host === 'music.apple.com') {
    const [, country, type, slug, id] = /^\/([a-z]{2})\/(playlist|album)\/([^/]+)\/([\w.-]+)$/.exec(url.pathname) ?? [];
    if (id) return { service: 'Apple Music', id: 'am_' + id.replace(/\W/g, '_'), embed: `https://embed.music.apple.com/${country}/${type}/${id}`, url: url.origin + url.pathname, height: 352, title: decodeURIComponent(slug).replaceAll('-', ' ') };
  }
}
export async function describeLink(link) {
  if (!link.oembed) return { name: link.title ?? link.service };
  const data = await json(link.oembed + encodeURIComponent(link.url));
  return { name: String(data.title ?? link.service).slice(0, 120), channel: data.author_name, image: https(data.thumbnail_url) };
}
