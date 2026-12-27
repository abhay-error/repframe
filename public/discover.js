// Search outside sources, copy movements from video, and add exercises to the library.
import { exercises, muscles, label } from './exercises.js';
import { infer, motionNames, gearNames } from './infer.js';
import { $, make, icon, call, youtubePlayer, credit, player, exerciseCard, summary, setupDialog, demo } from './ui.js';
import { captureTab, captureVideo, toTake } from './capture.js';

const sources = { youtube: ['YouTube', 'videos'], database: ['Free Exercise DB', 'databases'], wger: ['wger', 'databases'], wikipedia: ['Wikipedia', 'articles'] };
const time = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const oneSided = ['lunge', 'split', 'climber', 'run']; // left and right really do differ here
const hangs = ['pullup', 'hangingRaise', 'dip'];

export function setupDiscover({ owned, onAdd }) {
  const dialog = $('add'), view = player($('a-canvas'), $('a-play'));
  let run = 0, item, samples, abort, working = false;
  view.active = () => dialog.open && !working;
  $('f-muscle').append(new Option('Any muscle', ''), ...Object.entries(muscles).map(([id, name]) => new Option(name, id)));
  $('f-equipment').append(new Option('Any equipment', ''), ...['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'bodyweight', 'band', 'ez_bar', 'medicine_ball', 'exercise_ball'].map(id => new Option(label(id), id)));
  $('f-level').append(new Option('Any level', ''), ...['beginner', 'intermediate', 'advanced'].map(id => new Option(label(id), id)));
  $('a-gear').append(...Object.entries(gearNames).map(([id, name]) => new Option(name, id)));

  function card(found) {
    const video = Boolean(found.youtube), meta = [summary(found), found.seconds && time(found.seconds), found.views && `${Intl.NumberFormat('en', { notation: 'compact' }).format(found.views)} views`].filter(Boolean).join(' · ');
    // A guessed movement is not shown as fact: those cards keep their photo.
    const sure = found.match === 'close' || (video && found.motion);
    return exerciseCard(sure ? found : { ...found, motion: '' }, { onOpen: () => open(found), meta, badge: owned(found.id) ? 'In your library' : '', inset: video && found.thumb });
  }
  const article = a => make('a', { className: 'card article', href: a.url, target: '_blank', rel: 'noreferrer' }, make('div', { className: 'text' }, make('strong', { textContent: a.name }), make('small', { textContent: a.text })));
  const noKey = q => make('div', { className: 'notice' }, make('p', { textContent: 'To list YouTube results here, add a free Google API key to the .env file (the README shows how), then restart. Without a key, find a video on YouTube and paste its link above.' }),
    make('a', { className: 'link', href: 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: (q || 'strength') + ' exercise form' }), target: '_blank', rel: 'noreferrer', textContent: `Search YouTube for “${q || 'strength'}”` }));
  async function search() {
    if (demo) return $('results').replaceChildren(make('div', { className: 'notice' }, make('p', { textContent: 'Searching YouTube, exercise databases and articles works in the installed app. In this demo you can turn your own video or a YouTube link into a 3D exercise. Exercises are kept in this browser.' })));
    const mine = ++run, q = $('d-query').value.trim(), scope = $('f-source').value;
    const filters = { q, muscle: $('f-muscle').value, equipment: $('f-equipment').value, level: $('f-level').value };
    const chosen = Object.entries(sources).filter(([id, [, group]]) => (!scope || group === scope) && (q || id === 'database' || (id === 'youtube' && scope)));
    $('results').replaceChildren(...chosen.map(([id, [title]]) => {
      const count = make('span', { className: 'number' }), body = make('div', { className: 'cards' }, make('p', { textContent: 'Searching…' }));
      call(`/api/discover/${id}?` + new URLSearchParams(filters)).then(data => {
        if (mine !== run) return;
        if (data.needsKey) return body.replaceChildren(noKey(q));
        if (!data.items.length) return body.replaceChildren(make('p', { textContent: 'Nothing found here. Try fewer words or filters.' }));
        const total = data.total ?? data.items.length, build = id === 'wikipedia' ? article : card;
        count.textContent = total > data.items.length ? `${data.items.length} of ${total}` : total;
        body.replaceChildren(...data.items.slice(0, 12).map(build));
        if (data.items.length > 12) { const more = make('button', { type: 'button', className: 'secondary more', textContent: `Show ${data.items.length - 12} more`, onclick: () => { more.remove(); body.append(...data.items.slice(12).map(build)); } }); body.append(more); }
      }).catch(error => { if (mine === run) body.replaceChildren(make('p', { textContent: error.message })); });
      return make('section', {}, make('h3', {}, title, ' ', count), body);
    }));
  }
  $('discover-form').onsubmit = event => { event.preventDefault(); search(); };
  for (const id of ['f-source', 'f-muscle', 'f-equipment', 'f-level']) $(id).onchange = search;
  $('paste-form').onsubmit = async event => {
    event.preventDefault(); $('paste-note').textContent = 'Looking up the video…';
    try { const found = await call('/api/video?' + new URLSearchParams({ url: $('paste').value })); $('paste-note').textContent = ''; $('paste').value = ''; open(found); }
    catch (error) { $('paste-note').textContent = error.message; }
  };
  $('own-file').onchange = () => {
    const [file] = $('own-file').files; if (!file) return; $('own-file').value = '';
    const name = file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 80) || 'My exercise', guess = infer({ name });
    open({ id: 'own_' + crypto.randomUUID(), name, secondary: [], equipment: [], steps: [], images: [], source: { name: 'Your video' }, ...guess });
    captureFile(file);
  };

  // Movement capture
  const status = (text, value) => { $('c-note').textContent = text; $('c-progress').hidden = value === undefined; if (value !== undefined) $('c-progress').value = value; };
  function useSamples() {
    const { take, clean, still } = toTake(samples, { even: $('c-even').checked, hold: hangs.includes(item.preset) ? 'hands' : 'feet' });
    item.take = take; fillMotions(); $('a-motion').value = 'take'; view.phase = 0; paint();
    status(still ? 'The person barely moved, so this looks like a held pose.' : clean ? `Captured one ${take.seconds.toFixed(1)}-second repetition.` : `No clear repeat was found, so the whole ${take.seconds.toFixed(1)} seconds loop. Capturing two full reps works best.`);
    $('c-even-row').hidden = false;
  }
  async function capture(work) {
    if (working) return; const mine = item;
    working = true; $('a-save').disabled = true; $('c-file').disabled = true;
    try { const found = await work((text, value) => { if (item === mine && dialog.open) status(text, value); }); if (item === mine && dialog.open) { samples = found; useSamples(); $('a-stage').scrollIntoView({ block: 'nearest' }); } }
    catch (error) { if (item === mine) status(error.message); }
    working = false; abort = undefined; $('a-save').disabled = false; $('c-file').disabled = false; if (item) startLabel();
  }
  async function captureFile(file) {
    const url = URL.createObjectURL(file), video = make('video', { src: url, muted: true, playsInline: true, preload: 'auto' });
    await capture(progress => captureVideo(video, progress)); URL.revokeObjectURL(url);
  }
  $('c-file').onchange = () => { const [file] = $('c-file').files; $('c-file').value = ''; if (file) captureFile(file); };
  $('c-even').onchange = () => { if (samples) useSamples(); };
  function startLabel() {
    const button = $('c-start'), source = item.youtube || item.clip; button.hidden = !source;
    button.querySelector('span').textContent = abort ? 'Stop and use this' : 'Copy movement';
    $('c-help').textContent = item.youtube ? 'Play the video to a clear view of the whole body. Then press Copy movement and share this tab for up to 12 seconds, or two full reps.' : item.clip ? 'The mannequin will follow the person in this clip.' : 'Choose a video of one person with the whole body in view. It stays on your computer.';
  }
  $('c-start').onclick = () => {
    if (abort) return abort.abort();
    if (item.youtube) {
      const frame = $('a-media').querySelector('iframe'); frame.scrollIntoView({ block: 'center' });
      abort = new AbortController(); const { signal } = abort; startLabel(); capture(progress => captureTab(frame, progress, signal));
    } else capture(async progress => {
      progress('Getting the clip…', 0);
      const file = await fetch('/api/clip?' + new URLSearchParams({ url: item.clip })).then(r => { if (!r.ok) throw 0; return r.blob(); }).catch(() => { throw new Error('The clip could not be downloaded. Try again in a moment.'); });
      const url = URL.createObjectURL(file); try { return await captureVideo(make('video', { src: url, muted: true, playsInline: true, preload: 'auto' }), progress); } finally { URL.revokeObjectURL(url); }
    });
  };

  // Add window
  function fillMotions() { $('a-motion').replaceChildren(...(item.take ? [new Option('Copied from video', 'take')] : []), new Option('None', ''), ...Object.entries(motionNames).map(([id, name]) => new Option(name, id))); }
  function paint() {
    const choice = $('a-motion').value, copied = choice === 'take';
    if (!copied) item.preset = choice;
    item.gear = $('a-gear').value; item.primary = [...$('a-muscles').querySelectorAll(':checked')].map(box => box.value);
    item.secondary = (item.secondary ?? []).filter(m => !item.primary.includes(m));
    const shown = { ...item, motion: item.preset, take: copied ? item.take : undefined };
    $('a-gear').disabled = !choice; $('a-stage').hidden = !choice; $('a-match').hidden = copied;
    view.item = choice ? shown : null; view.paint(); return shown;
  }
  function open(found) {
    abort?.abort(); item = structuredClone(found); item.preset = item.motion ?? ''; samples = undefined;
    const twin = item.match === 'close' && !item.primary.length && exercises.find(e => e.motion === item.motion);
    if (twin) { item.primary = [...(twin.primary.length ? twin.primary : twin.secondary)]; item.secondary = twin.primary.length ? [...twin.secondary] : []; if (!item.steps.length) item.steps = [...twin.steps]; }
    fillMotions(); $('a-name').value = item.name; $('a-motion').value = item.take ? 'take' : item.preset; $('a-gear').value = item.gear ?? '';
    $('a-match').textContent = { close: 'Matched from the exercise name.', guess: 'This is a guess from the muscles worked. Check it, or copy the real movement from a video.', none: 'No built-in animation fits this exercise.' }[item.match] ?? '';
    $('a-borrowed').textContent = item.borrowed ? `Muscles and steps come from the closest database entry: ${item.borrowed}.` : '';
    $('a-muscles').replaceChildren(...Object.entries(muscles).map(([id, name]) => make('label', {}, make('input', { type: 'checkbox', value: id, checked: item.primary.includes(id), onchange: paint }), name)));
    $('a-media').replaceChildren(...(item.youtube ? [youtubePlayer(item.youtube, item.name)] : item.clip ? [make('video', { src: item.clip, controls: true, muted: true, loop: true, className: 'video' })] : (item.images ?? []).map(src => make('img', { src, alt: '', referrerPolicy: 'no-referrer' }))));
    $('a-steps').replaceChildren(...item.steps.map(s => make('li', { textContent: s }))); $('a-steps').previousElementSibling.previousElementSibling.hidden = !item.steps.length;
    $('a-credit').replaceChildren(credit(item.source));
    $('a-title').textContent = owned(item.id) ? 'Edit exercise' : 'Add to library'; $('a-save').textContent = owned(item.id) ? 'Save changes' : 'Add to library'; $('a-note').textContent = '';
    $('c-even').checked = !oneSided.includes(item.preset); $('c-even-row').hidden = true; status(''); startLabel();
    Object.assign(view, { yaw: 0, pitch: 9, phase: 0 });
    dialog.showModal(); dialog.scrollTop = 0; $('a-title').focus(); paint();
  }
  $('a-motion').onchange = $('a-gear').onchange = paint;
  $('a-form').onsubmit = async event => {
    event.preventDefault(); if (working) return; $('a-save').disabled = true;
    try {
      const saved = await call('/api/library/exercises', { method: 'POST', body: { ...paint(), name: $('a-name').value, poster: item.poster ?? item.thumb ?? item.images?.[0] } });
      dialog.close(); onAdd(saved); if (!$('discover').hidden) search();
    } catch (error) { $('a-note').textContent = error.message; }
    $('a-save').disabled = false;
  };
  setupDialog(dialog, $('a-close'), () => { abort?.abort(); view.item = null; $('a-media').replaceChildren(); });
  let started = false;
  return { edit: open, start() { if (!started) { started = true; search(); } }, find(name) { started = true; $('d-query').value = name; for (const id of ['f-source', 'f-muscle', 'f-equipment', 'f-level']) $(id).value = ''; search(); } };
}
