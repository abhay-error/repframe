// Workout music: streaming playlists in their official players, and audio files from the music/ folder.
import { $, make, icon, call } from './ui.js';
export async function setupMusic() {
  const panel = $('music'), audio = $('audio');
  const toggle = open => { panel.classList.toggle('open', open); panel.inert = !open; $('music-toggle').setAttribute('aria-expanded', open); };
  // Closing only hides the panel, so the music keeps playing.
  $('music-toggle').onclick = () => toggle(!panel.classList.contains('open'));
  $('music-close').onclick = () => { toggle(false); $('music-toggle').focus(); };
  toggle(false);
  let playlists = (await call('/api/library').catch(() => ({ playlists: [] }))).playlists, tracks = [], at = -1, playing;

  function play(list) {
    playing = list.id; audio.pause();
    $('player').replaceChildren(make('iframe', { src: list.embed, title: list.name, height: list.height, allow: 'autoplay; encrypted-media; clipboard-write; picture-in-picture; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin' }));
    show();
  }
  function show() {
    $('playlists').replaceChildren(...playlists.map(list => make('li', {},
      make('button', { type: 'button', className: 'row', onclick: () => play(list), ariaPressed: String(playing === list.id) }, make('strong', { textContent: list.name }), make('small', { textContent: list.service })),
      make('button', { type: 'button', className: 'round', ariaLabel: `Remove ${list.name}`, onclick: async () => {
        try { await call('/api/library/playlists/' + encodeURIComponent(list.id), { method: 'DELETE' }); } catch (error) { $('music-note').textContent = error.message; return; }
        playlists = playlists.filter(p => p !== list);
        if (playing === list.id) { playing = undefined; $('player').replaceChildren(); }
        show();
      } }, icon('close')))));
  }
  async function save(url) {
    $('music-note').textContent = 'Checking the link…';
    try { const saved = await call('/api/library/playlists', { method: 'POST', body: { url } }); playlists = [...playlists.filter(p => p.id !== saved.id), saved]; $('music-note').textContent = ''; play(saved); return true; }
    catch (error) { $('music-note').textContent = error.message; }
  }
  $('music-form').onsubmit = async event => {
    event.preventDefault(); const text = $('music-input').value.trim(); if (!text) return;
    $('found').replaceChildren();
    if (/^https?:|^[\w.]+\.com\//i.test(text)) { if (await save(text)) $('music-input').value = ''; return; }
    $('music-note').textContent = 'Searching…';
    const out = (name, url) => make('a', { className: 'link', href: url, target: '_blank', rel: 'noreferrer', textContent: name });
    try {
      const data = await call('/api/discover/playlists?' + new URLSearchParams({ q: text }));
      $('music-note').textContent = data.needsKey ? 'Find a playlist on one of these, then paste its link here:' : data.items.length ? '' : 'No playlist found.';
      const q = encodeURIComponent(text + ' workout');
      $('found').replaceChildren(...data.needsKey ? [out('Spotify', `https://open.spotify.com/search/${q}/playlists`), out('YouTube', `https://www.youtube.com/results?search_query=${q}+playlist`), out('SoundCloud', `https://soundcloud.com/search/sets?q=${q}`)]
        : data.items.map(p => make('button', { type: 'button', className: 'row', onclick: () => save(p.url) }, make('strong', { textContent: p.name }), make('small', { textContent: `${p.channel} · YouTube` }))));
    } catch (error) { $('music-note').textContent = error.message; }
  };

  function track(index) {
    if (!tracks.length) return;
    at = (index + tracks.length) % tracks.length; playing = undefined; $('player').replaceChildren(); show();
    audio.src = tracks[at].url; audio.play().catch(() => {}); list();
  }
  function list() {
    $('files').hidden = !tracks.length; $('files-empty').hidden = tracks.length > 0;
    $('tracks').replaceChildren(...tracks.map((t, i) => make('li', {}, make('button', { type: 'button', className: 'row', onclick: () => track(i), ariaPressed: String(i === at) }, make('strong', { textContent: t.name })))));
  }
  const load = async () => { const current = tracks[at]?.url; tracks = await call('/api/music').catch(() => []); at = tracks.findIndex(t => t.url === current); list(); };
  $('refresh').onclick = load; $('previous').onclick = () => track(at - 1);
  const next = () => track($('shuffle').checked && tracks.length > 1 ? (at + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length : at + 1);
  $('next').onclick = next; audio.onended = next;
  show(); await load();
}
