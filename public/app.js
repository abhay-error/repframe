import { exercises, label } from './exercises.js';
import { draw, duration } from './figure.js';
import { makeSearch } from './search.js';
import { $, still, make, call, icon, youtubePlayer, credit, player, exerciseCard, summary, animated, save, setupDialog, demo } from './ui.js';
import { setupDiscover } from './discover.js';
import { setupMusic } from './music.js';

const packs = await call('/api/packs').catch(() => []);
let added = (await call('/api/library').catch(() => ({ exercises: [] }))).exercises;
// A pack exercise replaces the built-in one with the same name.
const taken = new Set(packs.map(p => p.name.toLowerCase()));
const base = [...packs, ...exercises.filter(e => !taken.has(e.name.toLowerCase()))];
let items, search, shown;

// Hero
const hero = player($('hero'), $('hero-play'));
Object.assign(hero, { background: 'transparent', active: () => !document.querySelector('dialog[open]') });
const picks = ['back_squat', 'deadlift', 'pull_up', 'bench_press', 'kettlebell_swing', 'overhead_press'].map(id => exercises.find(e => e.id === id));
let pick = 0;
function showPick(step) {
  pick = (pick + step + picks.length) % picks.length; Object.assign(hero, { item: picks[pick], phase: .3, yaw: 0, pitch: 9 });
  $('hero-name').textContent = hero.item.name; $('hero-muscles').textContent = hero.item.primary.map(label).join(', '); $('hero').setAttribute('aria-label', hero.item.name + ' animation'); hero.paint();
}
$('hero-prev').onclick = () => showPick(-1); $('hero-next').onclick = () => showPick(1); showPick(0);

// Library
const filters = { muscle: [i => i.primary, 'All muscles'], equipment: [i => i.equipment, 'All equipment'], pattern: [i => [i.pattern], 'All movements'], level: [i => [i.level], 'All levels'] };
function fillFilters() {
  for (const [id, [read, all]] of Object.entries(filters)) {
    const kept = $(id).value, counts = new Map(); for (const item of items) for (const v of read(item)) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
    $(id).replaceChildren(new Option(all, ''), ...[...counts].sort((a, b) => label(a[0]).localeCompare(label(b[0]))).map(([v, n]) => new Option(`${label(v)} (${n})`, v)));
    $(id).value = counts.has(kept) ? kept : ''; $(id).onchange = refresh;
  }
}
const cards = new Map();
function refresh() {
  shown = search($('query').value).filter(item => Object.entries(filters).every(([id, [read]]) => !$(id).value || read(item).includes($(id).value)));
  $('grid').replaceChildren(...shown.map(item => { if (!cards.has(item)) cards.set(item, exerciseCard(item, { onOpen: () => open(item), meta: summary(item), badge: item.take ? 'Movement from video' : item.source && `From ${item.source.name}` })); return cards.get(item); }));
  $('count').textContent = shown.length === items.length ? `${items.length} exercises` : `${shown.length} of ${items.length}`;
  $('empty').hidden = shown.length > 0;
  $('clear').hidden = !$('query').value && Object.keys(filters).every(id => !$(id).value);
}
function rebuild() {
  items = [...added, ...base]; search = makeSearch(items);
  $('intro').textContent = 'A 3D exercise library on your own computer. Paste a video and the mannequin learns the movement.';
  fillFilters(); refresh();
}
$('query').oninput = refresh;
$('clear').onclick = () => { $('query').value = ''; for (const id in filters) $(id).value = ''; refresh(); $('query').focus(); };
$('csv').onclick = () => {
  const cell = v => { const text = String(v ?? ''); return `"${(/^[=+\-@]/.test(text) ? "'" : '') + text.replaceAll('"', '""')}"`; };
  const lines = [['id', 'name', 'primary', 'secondary', 'equipment', 'movement', 'level'], ...shown.map(i => [i.id, i.name, i.primary.join(';'), i.secondary.join(';'), i.equipment.join(';'), i.pattern, i.level])];
  save(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }), 'exercises.csv');
};
rebuild();

// Detail
const dialog = $('detail'), canvas = $('d-canvas'), video = $('d-video'), view = player(canvas, $('d-play'));
view.active = () => dialog.open && !view.locked;
let current;
function setBackground(bg) {
  view.background = bg; $('stage').className = 'stage ' + bg;
  for (const b of document.querySelectorAll('[data-bg]')) b.setAttribute('aria-pressed', b.dataset.bg === bg);
  if (animated(current) || !current.videos) return view.paint();
  const pool = current.videos.filter(v => bg === 'transparent' ? v.container === ('GestureEvent' in window ? 'mov' : 'webm') : v.background === bg && v.container === 'mp4');
  const choice = pool.sort((a, b) => b.width - a.width)[0];
  if (choice) { video.src = choice.url; if (!still) video.play().catch(() => {}); }
  $('note').textContent = choice ? '' : 'This pack has no video for that background.';
}
function open(item) {
  current = item;
  const moving = animated(item), pack = !moving && Boolean(item.videos);
  canvas.hidden = $('png').hidden = $('webm').hidden = $('d-play').hidden = !moving; video.hidden = !pack; $('stage').hidden = $('tools').hidden = !moving && !pack;
  $('d-media').replaceChildren(...(item.youtube ? [youtubePlayer(item.youtube, item.name)] : item.clip ? [make('video', { src: item.clip, controls: true, muted: true, loop: true, className: 'video' })]
    : (item.images ?? []).map(src => make('img', { src, alt: '', referrerPolicy: 'no-referrer' }))), ...(item.source ? [credit(item.source)] : []));
  $('d-remove').hidden = $('d-edit').hidden = !item.source; $('note').textContent = moving ? 'Drag the figure to rotate it.' : ''; $('d-note').textContent = '';
  $('d-name').textContent = item.name; canvas.setAttribute('aria-label', item.name + ' animation');
  const facts = [['Primary', item.primary, 'p'], ['Secondary', item.secondary, 's'], ['Equipment', item.equipment], ['Movement', [item.pattern]], ['Level', [item.level]]];
  $('facts').replaceChildren(...facts.filter(([, v]) => v.some(Boolean)).flatMap(([k, v, className]) => [make('dt', { textContent: k }), className ? make('dd', {}, ...v.map(x => make('span', { className, textContent: label(x) }))) : make('dd', { textContent: v.map(label).join(', ') })]));
  $('steps').previousElementSibling.hidden = !item.steps.length;
  $('steps').replaceChildren(...item.steps.map(s => make('li', { textContent: s })));
  $('json').textContent = JSON.stringify(item, (key, value) => key === 'frames' ? `${value.length} poses` : value, 2);
  Object.assign(view, { item: moving ? item : null, yaw: 0, pitch: 9, phase: 0 });
  dialog.showModal(); $('d-name').focus(); dialog.scrollTop = 0; setBackground('light');
}
for (const b of document.querySelectorAll('[data-bg]')) b.onclick = () => { if (!view.locked) setBackground(b.dataset.bg); };
setupDialog(dialog, $('close'), () => { $('d-media').replaceChildren(); video.pause(); video.removeAttribute('src'); video.load(); });
$('png').onclick = () => { draw(canvas, current, { ...view, quality: 2 }); canvas.toBlob(blob => save(blob, `${current.id}-${view.background}.png`), 'image/png'); };
$('webm').onclick = async () => {
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type) { $('note').textContent = 'This browser cannot record video.'; return; }
  view.locked = true; $('webm').disabled = true; $('note').textContent = 'Recording one repetition…';
  const item = current, bg = view.background, seconds = duration(item), chunks = [];
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 });
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(done => { recorder.onstop = done; });
  draw(canvas, item, { ...view, phase: 0 }); recorder.start();
  const begin = performance.now();
  await new Promise(done => { const frame = () => { const at = (performance.now() - begin) / 1000 / seconds; if (at >= 1) return done(); draw(canvas, item, { ...view, phase: at, quality: 1.5 }); setTimeout(frame, 1000 / 30); }; frame(); });
  recorder.stop(); await stopped;
  save(new Blob(chunks, { type }), `${item.id}-${bg}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`);
  view.locked = false; $('webm').disabled = false; $('note').textContent = 'Video saved.'; if (view.item) view.paint();
};

// Navigation, web search and music
const discover = setupDiscover({ owned: id => added.some(e => e.id === id), onAdd(saved) {
  added = [saved, ...added.filter(e => e.id !== saved.id)]; rebuild();
  $('toast').replaceChildren(`${saved.name} is in your library.`, make('button', { type: 'button', textContent: 'Open', onclick: () => { $('toast').replaceChildren(); showTab('catalog'); open(saved); } }));
  clearTimeout(discover.timer); discover.timer = setTimeout(() => $('toast').replaceChildren(), 8000);
} });
const tabs = document.querySelectorAll('nav [data-go]');
function showTab(name) {
  for (const id of ['catalog', 'discover']) $(id).hidden = id !== name;
  for (const tab of tabs) if (tab.dataset.go === name) tab.setAttribute('aria-current', 'true'); else tab.removeAttribute('aria-current');
  if (name === 'discover') discover.start();
}
showTab('catalog');
for (const link of document.querySelectorAll('[data-go]')) link.addEventListener('click', () => showTab(link.dataset.go));
$('d-find').onclick = () => { const { name } = current; dialog.close(); discover.find(name); showTab('discover'); $('library').scrollIntoView(); };
$('d-edit').onclick = () => { const item = current; dialog.close(); discover.edit(item); };
$('d-remove').onclick = async () => {
  const item = current;
  if (!confirm(`Remove ${item.name} from your library?`)) return;
  try { await call('/api/library/exercises/' + encodeURIComponent(item.id), { method: 'DELETE' }); } catch (error) { $('d-note').textContent = error.message; return; }
  added = added.filter(e => e.id !== item.id); dialog.close(); rebuild();
};
if (demo) $('music-toggle').hidden = $('music').hidden = true; else setupMusic();
