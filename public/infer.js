// Picks the built-in animation that best fits an exercise from its name, muscles and equipment.
// match: 'close' when the name states the movement, 'guess' when only the muscles hint at it, 'none' when nothing fits.
const free = 'free'; // Load depends on the equipment.
const rules = [
  [/stretch|foam roll|smr|yoga|mobility/, null],
  [/jumping jack|star jump/, 'jack', ''], [/mountain climber/, 'climber', ''],
  [/face pull/, 'facePull', 'cable:face'], [/\bswings?\b/, 'swing', 'kettlebell'],
  [/bulgarian|rear foot elevated/, 'split', free], [/lunge|split squat|step.?up/, 'lunge', free],
  [/hip thrust/, 'thrust', 'bar:hip'], [/glute bridge|hip (raise|lift)|butt lift|\bbridge\b/, 'bridge', ''],
  [/good.?morning/, 'hinge', 'bar:back'], [/romanian|stiff.?leg|straight.?leg.*deadlift|\brdl\b/, 'hinge', free], [/deadlift/, 'deadlift', free],
  [/calf|calve|toe raise/, 'calf', free], [/leg extension|knee extension/, 'legExtension', ''], [/(leg|hamstring) curl/, 'legCurl', ''],
  [/squat|thruster|wall sit/, 'squat', free],
  [/pull.?downs?\b/, 'pulldown', 'bar:cable'], [/(pull|chin|muscle).?ups?\b/, 'pullup', 'fixedbar'],
  [/hanging.*raise|(toes|knees) to bar/, 'hangingRaise', 'fixedbar'],
  [/(push|press).?downs?\b/, 'pushdown', 'cable:high'], [/skull|lying.*tricep|nose.?breaker/, 'skull', 'bar'],
  [/tricep.*extension|overhead extension|french press/, 'overheadExtension', 'bell'], [/\bdips?\b/, 'dip', 'parallel'],
  [/crunch|sit.?ups?\b|v.?ups?\b/, 'crunch', ''], [/side plank/, null], [/plank/, 'plank', ''],
  [/(push|press).?ups?\b/, 'pushup', ''],
  [/(reverse|rear|bent).*\bfl(y|ye|yes|ies)\b|rear delt.*(raise|row)/, 'rearFly', 'dumbbells'], [/\bfl(y|ye|yes|ies)\b|pec deck/, 'fly', 'dumbbells'],
  [/(side|lateral) raise/, 'lateral', 'dumbbells'], [/front.*raise/, 'front', free], [/shrug/, 'shrug', free],
  [/upright row/, null], [/(seated|cable).*\brows?\b/, 'seatedRow', 'cable:front'], [/\brows?\b/, 'row', free],
  [/incline.*press/, 'incline', free], [/leg press/, 'squat', '', 'guess'], [/decline.*press/, 'bench', free, 'guess'],
  [/seated.*(shoulder|overhead|military|arnold|dumbbell) press|arnold/, 'seatedPress', free], [/(shoulder|overhead|military|push|strict) press/, 'overhead', free],
  [/(bench|chest|floor|close.?grip|dumbbell) press/, 'bench', free], [/wrist curl/, null], [/\bcurls?\b/, 'curl', free],
  [/\brunning\b|\bjog|sprint|treadmill/, 'run', ''],
];
const byMuscle = { quads: ['squat', free], hamstrings: ['hinge', free], glutes: ['bridge', ''], calves: ['calf', free], pecs: ['bench', free], lats: ['row', free], traps_mid: ['row', free],
  traps_upper: ['shrug', free], delts_front: ['overhead', free], delts_lateral: ['lateral', 'dumbbells'], delts_rear: ['rearFly', 'dumbbells'], biceps: ['curl', free], triceps: ['pushdown', 'cable:high'], abs: ['crunch', ''], obliques: ['crunch', ''], lower_back: ['hinge', free] };
const works = { squat: ['quads', 'glutes'], lunge: ['quads', 'glutes'], split: ['quads', 'glutes'], hinge: ['hamstrings', 'glutes'], deadlift: ['hamstrings', 'glutes'], swing: ['glutes', 'hamstrings'], thrust: ['glutes'], bridge: ['glutes'],
  calf: ['calves'], legExtension: ['quads'], legCurl: ['hamstrings'], bench: ['pecs'], incline: ['pecs'], fly: ['pecs'], pushup: ['pecs'], dip: ['pecs', 'triceps'], plank: ['abs'], climber: ['abs'], crunch: ['abs'], hangingRaise: ['abs'],
  overhead: ['delts_front'], seatedPress: ['delts_front'], lateral: ['delts_lateral'], front: ['delts_front'], rearFly: ['delts_rear'], facePull: ['delts_rear'], shrug: ['traps_upper'], curl: ['biceps'],
  pushdown: ['triceps'], skull: ['triceps'], overheadExtension: ['triceps'], pullup: ['lats'], pulldown: ['lats'], row: ['lats', 'traps_mid'], seatedRow: ['lats', 'traps_mid'] };

function load(motion, name, equipment) {
  const has = word => name.includes(word) || equipment.some(e => e.includes(word));
  const bar = has('barbell') || has('ez_bar') || has('smith') || has('landmine') || has('trap bar');
  if (motion === 'squat' && (/goblet/.test(name) || (has('kettlebell') && !bar))) return 'bell';
  if (has('dumbbell') || has('kettlebell')) return 'dumbbells';
  if (['squat', 'lunge', 'split', 'calf'].includes(motion)) return bar ? /front/.test(name) ? 'bar:front' : 'bar:back' : '';
  if (has('bodyweight')) return '';
  if (bar || ['bench', 'incline', 'deadlift', 'row', 'curl', 'overhead', 'hinge'].includes(motion)) return 'bar';
  return ['shrug', 'front', 'seatedPress'].includes(motion) ? 'dumbbells' : '';
}
export function infer({ name, primary = [], equipment = [], pattern }) {
  const text = name.toLowerCase().replace(/[-_]/g, ' ');
  const done = (motion, gear, match) => ({ motion, gear: gear === free ? load(motion, text, equipment) : gear, match, primary: primary.length ? primary : works[motion] ?? [] });
  const rule = pattern === 'stretching' ? [0, null] : rules.find(([test]) => test.test(text));
  if (rule) return rule[1] ? done(rule[1], rule[2], rule[3] ?? 'close') : { motion: '', gear: '', match: 'none', primary };
  if (pattern === 'cardio') return done('run', '', 'guess');
  const muscle = primary.find(id => byMuscle[id]);
  return muscle ? done(...byMuscle[muscle], 'guess') : { motion: '', gear: '', match: 'none', primary };
}
export const motionNames = { squat: 'Squat', lunge: 'Lunge', split: 'Bulgarian split squat', hinge: 'Hip hinge', deadlift: 'Deadlift', swing: 'Swing', thrust: 'Hip thrust', bridge: 'Glute bridge', calf: 'Calf raise', legExtension: 'Leg extension', legCurl: 'Leg curl',
  bench: 'Flat press', incline: 'Incline press', fly: 'Chest fly', pushup: 'Push-up', dip: 'Dip', overhead: 'Standing overhead press', seatedPress: 'Seated overhead press', lateral: 'Lateral raise', front: 'Front raise', rearFly: 'Reverse fly', facePull: 'Face pull', shrug: 'Shrug',
  curl: 'Biceps curl', pushdown: 'Triceps pushdown', overheadExtension: 'Overhead triceps extension', skull: 'Skull crusher', pullup: 'Pull-up', pulldown: 'Pulldown', row: 'Bent-over row', seatedRow: 'Seated row',
  crunch: 'Crunch', hangingRaise: 'Hanging knee raise', plank: 'Plank', climber: 'Mountain climber', jack: 'Jumping jack', run: 'Running' };
export const gearNames = { '': 'No equipment', bar: 'Barbell in hands', 'bar:back': 'Barbell on back', 'bar:front': 'Barbell in front', 'bar:hip': 'Barbell on hips', dumbbells: 'Two dumbbells', bell: 'One dumbbell', kettlebell: 'Kettlebell',
  'cable:high': 'High cable', 'cable:front': 'Low cable', 'cable:face': 'Face-height cable', 'bar:cable': 'Cable bar', fixedbar: 'Pull-up bar', parallel: 'Parallel bars' };
