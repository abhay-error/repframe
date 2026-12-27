// Pieces shared by every screen.
import { label } from './exercises.js';
import { draw, duration } from './figure.js';
export const $ = id => document.getElementById(id);
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter(c => c != null)); return node; };
export function icon(name) { const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use'); use.setAttribute('href', '#i-' + name); svg.append(use); return svg; }
// Without its server (the online demo, or ?demo on your own copy) the app keeps exercises in the browser instead.
export const demo = !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || new URLSearchParams(location.search).has('demo');
function demoCall(url, { method = 'GET', body } = {}) {
  const read = () => JSON.parse(localStorage.getItem('repframe') ?? '[]'), write = list => { try { localStorage.setItem('repframe', JSON.stringify(list)); } catch { throw new Error('This browser could not save the exercise. Its storage may be full or turned off.'); } };
  const { pathname, searchParams } = new URL(url, location.origin), id = decodeURIComponent(pathname.split('/')[4] ?? '');
  if (pathname === '/api/library') return { exercises: read(), playlists: [] };
  if (pathname === '/api/library/exercises' && method === 'POST') { const item = structuredClone(body); for (const key of ['preset', 'match', 'thumb']) delete item[key]; write([item, ...read().filter(e => e.id !== item.id)]); return item; }
  if (pathname.startsWith('/api/library/exercises/') && method === 'DELETE') { write(read().filter(e => e.id !== id)); return {}; }
  if (pathname === '/api/video') {
    const youtube = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/.exec(searchParams.get('url'))?.[1];
    if (!youtube) throw new Error('That is not a YouTube video link.');
    return { id: 'yt_' + youtube, name: 'YouTube exercise', youtube, poster: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`, primary: [], secondary: [], equipment: [], steps: [], images: [], source: { name: 'YouTube', url: 'https://www.youtube.com/watch?v=' + youtube } };
  }
  if (pathname === '/api/packs') return [];
  throw new Error('This part needs the installed app.');
}
export async function call(url, options) {
  if (demo) return demoCall(url, options);
  const response = await fetch(url, options && { ...options, headers: { 'Content-Type': 'application/json' }, body: options.body && JSON.stringify(options.body) })
    .catch(() => { throw new Error('The app’s server is not running. Start it again with start.sh.'); });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'Something went wrong.');
  return data;
}
export const youtubePlayer = (id, title) => make('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`, title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin', className: 'video' });
export function credit(source) {
  const by = [source.author && `by ${source.author}`, source.license].filter(Boolean).join(', ');
  return make('p', { className: 'credit' }, 'Source: ', source.url ? make('a', { href: source.url, target: '_blank', rel: 'noreferrer', textContent: source.name }) : source.name, by && ` (${by})`);
}
export const animated = item => Boolean(item.motion || item.take);

// One clock drives every moving figure, and only those on screen.
const players = new Set();
let last = 0;
requestAnimationFrame(function tick(now) {
  requestAnimationFrame(tick);
  if (now - last < 30) return;
  const step = Math.min(now - last, 100) / 1000; last = now;
  for (const p of players) if (p.item && p.playing && p.visible && p.active()) { p.phase = (p.phase + step / duration(p.item)) % 1; p.paint(); }
});
export function player(canvas, button) {
  const p = { item: null, yaw: 0, pitch: 9, background: 'light', phase: 0, playing: !still, visible: false, active: () => true };
  p.paint = () => p.item && draw(canvas, p.item, p);
  p.toggle = on => { p.playing = on; button.replaceChildren(icon(on ? 'pause' : 'play')); button.setAttribute('aria-label', on ? 'Pause animation' : 'Play animation'); };
  button.onclick = () => p.toggle(!p.playing);
  p.toggle(p.playing); players.add(p);
  new IntersectionObserver(([e]) => { p.visible = e.isIntersecting; }).observe(canvas);
  canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = e => { if (!canvas.hasPointerCapture(e.pointerId) || p.locked) return; p.yaw -= e.movementX * .5; p.pitch = Math.max(2, Math.min(60, p.pitch + e.movementY * .3)); p.paint(); };
  return p;
}

// Every exercise uses the same card: the mannequin when there is a movement, a muted photo when there is not.
const lazy = new IntersectionObserver(entries => { for (const { target, isIntersecting } of entries) if (isIntersecting) { lazy.unobserve(target); draw(target, target.item, { phase: .36, quality: 1.6 }); } }, { rootMargin: '200px' });
const hovered = { item: null, playing: !still, visible: true, active: () => !document.querySelector('dialog[open]'), phase: 0, paint() { draw(this.canvas, this.item, { phase: this.phase }); } };
players.add(hovered);
const photo = (src, className = '') => make('img', { src, alt: '', className, loading: 'lazy', referrerPolicy: 'no-referrer', onerror() { this.remove(); } });
export function exerciseCard(item, { onOpen, meta, badge, inset }) {
  const picture = make('div', { className: 'picture' });
  const card = make('button', { type: 'button', className: 'card', onclick: onOpen }, picture, make('div', { className: 'text' }, make('strong', { textContent: item.name }), make('small', { textContent: meta }), badge && make('small', { className: 'has', textContent: badge })));
  if (animated(item)) {
    const canvas = make('canvas', { width: 380, height: 380, item }); picture.append(canvas); lazy.observe(canvas);
    if (inset) picture.append(photo(inset, 'inset'));
    const start = () => Object.assign(hovered, { item, canvas, phase: .36 }), stop = () => { if (hovered.canvas === canvas && hovered.item) { hovered.item = null; draw(canvas, item, { phase: .36, quality: 1.6 }); } };
    card.onpointerenter = card.onfocus = start; card.onpointerleave = card.onblur = stop;
  } else if (item.poster ?? item.thumb ?? item.images?.[0]) picture.append(photo(item.poster ?? item.thumb ?? item.images[0]));
  return card;
}
export const summary = item => [item.primary.map(label).join(', ') || label(item.pattern), item.equipment.map(label).join(', ')].filter(Boolean).join(' · ');
export function save(blob, name) {
  const link = make('a', { href: URL.createObjectURL(blob), download: name });
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
export function setupDialog(dialog, closer, onclose) {
  closer.onclick = () => dialog.close(); dialog.addEventListener('close', onclose);
  let pressed = false; const outside = e => { const r = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  dialog.onpointerdown = e => { pressed = outside(e); }; dialog.onclick = e => { if (pressed && outside(e)) dialog.close(); };
}
