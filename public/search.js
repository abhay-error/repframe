// Forgiving local search: plurals, joined words, gym shorthand and small typos.
import { label } from './exercises.js';
const shorthand = { bb: 'barbell', db: 'dumbbell', kb: 'kettlebell', rdl: 'romanian deadlift', ohp: 'overhead press', bp: 'bench press',
  dl: 'deadlift', bss: 'bulgarian split squat', legs: 'leg', arms: 'arm', situp: 'crunch', military: 'overhead', flye: 'fly' };
const regions = { back: ['lats', 'traps_upper', 'traps_mid', 'traps_lower', 'lower_back'], shoulder: ['delts_front', 'delts_lateral', 'delts_rear'],
  arm: ['biceps', 'triceps', 'forearms'], leg: ['quads', 'hamstrings', 'glutes', 'calves'], core: ['abs', 'obliques', 'lower_back'] };
const words = text => (text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) ?? []).map(w => w.length > 3 ? w.replace(/([^s])s$/, '$1') : w);
function typo(a, b) { // true when one insertion, deletion, substitution or swap apart
  if (a.length < 4 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
export const expand = text => String(text ?? '').trim().split(/\s+/).map(w => shorthand[w.toLowerCase()] ?? w).join(' ');
export function makeSearch(items) {
  const index = items.map(item => {
    const name = words(item.name);
    return { item, fields: [[4, [...name, ...name.slice(1).map((w, i) => name[i] + w)]], [3.5, words(item.primary.map(label).join(' '))],
      [2.5, words(item.equipment.join(' ').replaceAll('_', ' '))], [2, words(`${item.pattern ?? ''} ${item.level ?? ''}`.replaceAll('_', ' '))], [1, words(item.secondary.map(label).join(' '))]] };
  });
  return query => {
    const typed = words(query).flatMap(w => words(shorthand[w] ?? w));
    if (!typed.length) return items;
    const scored = [];
    for (const { item, fields } of index) {
      let total = 0;
      for (const word of typed) {
        let best = regions[word]?.some(id => item.primary.includes(id)) ? 3.4 : 0;
        for (const [weight, tokens] of fields) for (const token of tokens)
          best = Math.max(best, weight * (token === word ? 1 : token.startsWith(word) ? .9 : typo(word, token) ? .6 : 0));
        if (!best) { total = 0; break; }
        total += best;
      }
      if (total) scored.push([total, item]);
    }
    const top = Math.max(...scored.map(([s]) => s));
    return scored.filter(([s]) => s >= top * .45).sort((a, b) => b[0] - a[0]).map(([, item]) => item);
  };
}
