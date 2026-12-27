// Each motion is two poses, A and B, that the renderer eases between.
//   p   hip centre [y, z]        lean  torso pitch (0 upright, 90 prone, -90 supine)
//   u,r upper arm / forearm      t,s   thigh / shin    -> [pitch, outward] degrees, 0 = hanging down
//   f   ankle position (IK)      hw    hand position (IK)      suffix L overrides the left side
const stand = { p: [.92, 0], lean: 3, f: [.13, .07, 0], u: [0, 8], r: [8, 4] };
const supine = { p: [.55, .15], lean: -90, f: [.25, .07, .5] };
const incline = { p: [.52, .12], lean: -48, f: [.24, .07, .52] };
const seat = { p: [.55, 0], lean: -4, f: [.17, .07, .42] };
const hang = { p: [1, 0], lean: 0, t: [8, 3], s: [-25, 2] };
const plank = { p: [.42, -.05], lean: 68, f: [.08, .1, -.85], hw: [.27, .04, .42], toes: 'down' };
const pressDown = { u: [60, 72], r: [180, 5] }, pressUp = { u: [178, 12], r: [180, 2] };
const flat = [[.40, .3], [.40, -.72]], inclined = [[.38, .26], [.38, .02], [.86, -.52]], chair = [[.40, .2], [.40, -.14], [.98, -.2]];
const m = (a, b, more = {}) => ({ a, b: { ...a, ...b }, time: 2.8, yaw: 35, ...more });

export const motions = {
  squat: m({ ...stand, f: [.18, .07, 0], u: [40, 8], r: [125, -22] }, { p: [.5, -.27], lean: 36, u: [30, 8], r: [115, -22] }),
  lunge: m({ ...stand, p: [.86, -.03], f: [.11, .07, .34], fL: [-.11, .13, -.46] }, { p: [.5, -.03] }, { yaw: 55 }),
  split: m({ ...stand, p: [.86, .02], f: [.12, .07, .2], fL: [-.12, .52, -.56] }, { p: [.52, -.06], lean: 14 }, { yaw: 55, pad: [[.38, -.5], [.38, -.72]] }),
  hinge: m({ ...stand, u: [0, 4], r: [2, 2] }, { p: [.85, -.22], lean: 72 }, { yaw: 60 }),
  deadlift: m({ ...stand, u: [0, 9], r: [2, 3] }, { p: [.6, -.27], lean: 52 }, { yaw: 50 }),
  swing: m({ ...stand, p: [.84, -.2], lean: 62, u: [-18, 0], r: [-22, -14] }, { p: [.92, 0], lean: -2, u: [82, 0], r: [88, -18] }, { yaw: 55, time: 1.7 }),
  thrust: m({ p: [.25, 0], lean: -66, f: [.16, .07, .46] }, { p: [.47, .04], lean: -90 }, { yaw: 65, pad: [[.3, -.5], [.3, -.8]] }),
  bridge: m({ p: [.11, 0], lean: -90, f: [.13, .07, .42], u: [35, 25], r: [60, 10] }, { p: [.34, -.06], lean: -118, u: [60, 25], r: [75, 10] }, { yaw: 65 }),
  calf: m({ ...stand }, { p: [1.0, .02], f: [.13, .15, .02] }, { time: 2 }),
  legExtension: m({ ...seat, f: undefined, t: [90, 6], s: [0, 2], u: [-12, 14], r: [15, 4] }, { s: [84, 3] }, { yaw: 55, pad: chair }),
  legCurl: m({ p: [.58, 0], lean: 90, t: [-90, 4], s: [-88, 3], u: [35, 12], r: [70, 0] }, { s: [-195, 3] }, { yaw: 70, pad: [[.42, .6], [.42, -.4]] }),
  bench: m({ ...supine, ...pressUp }, pressDown, { yaw: 48, pad: flat }),
  incline: m({ ...incline, ...pressUp }, { ...pressDown, u: [40, 62] }, { yaw: 48, pad: inclined }),
  fly: m({ ...supine, u: [178, 8], r: [180, 2] }, { u: [150, 80], r: [172, 62] }, { yaw: 35, pad: flat }),
  pushup: m(plank, { p: [.16, .01], lean: 86 }, { yaw: 60, time: 2.4 }),
  climber: m({ ...plank, fL: [-.09, .16, -.15] }, { f: [.09, .16, -.15], fL: [-.08, .1, -.85] }, { yaw: 60, time: 1.1 }),
  plank: m({ p: [.245, 0], lean: 80, f: [.08, .1, -.85], u: [0, 2], r: [88, -8], toes: 'down' }, { p: [.255, 0] }, { yaw: 60, time: 4 }),
  overhead: m({ ...stand, u: [38, 38], r: [172, 2] }, { u: [178, 12], r: [180, 2] }, { }),
  seatedPress: m({ ...seat, u: [25, 62], r: [176, 4] }, { u: [178, 14], r: [180, 2] }, { pad: chair }),
  lateral: m({ ...stand }, { u: [12, 86], r: [16, 84] }),
  front: m({ ...stand, u: [4, 5], r: [6, 3] }, { u: [88, 5], r: [90, 3] }, { yaw: 50 }),
  rearFly: m({ ...stand, p: [.84, -.2], lean: 68 }, { u: [0, 84], r: [8, 78] }, { yaw: 30 }),
  shrug: m({ ...stand, lift: 0 }, { lift: .07 }, { time: 2 }),
  curl: m({ ...stand, u: [0, 6], r: [6, 5] }, { u: [14, 6], r: [142, 2] }, { yaw: 45 }),
  pushdown: m({ ...stand, lean: 10, u: [-2, 6], r: [95, -6] }, { u: [-4, 6], r: [2, -2] }, { yaw: 50 }),
  overheadExtension: m({ ...stand, u: [172, 10], r: [292, -14] }, { u: [176, 8], r: [182, -10] }, { yaw: 55 }),
  skull: m({ ...supine, u: [184, 6], r: [262, 2] }, { u: [182, 6], r: [181, 2] }, { yaw: 60, pad: flat }),
  dip: m({ ...hang, u: [0, 10], r: [0, 2], lean: 8, t: [5, 3], s: [-60, 2] }, { u: [-68, 14], r: [6, 2], lean: 24 }, { yaw: 50, anchor: [.98, 0] }),
  pullup: m({ ...hang, u: [180, 22], r: [180, 10] }, { u: [22, 48], r: [176, 0], lean: -10 }, { yaw: 25, anchor: [2.08, 0], time: 3 }),
  pulldown: m({ ...seat, u: [172, 26], r: [176, 14] }, { u: [22, 48], r: [172, 4], lean: -12 }, { yaw: 35, pad: chair.slice(0, 2) }),
  row: m({ ...stand, p: [.82, -.2], lean: 62, u: [2, 5], r: [4, 2] }, { u: [-72, 18], r: [12, 2] }, { yaw: 55 }),
  seatedRow: m({ p: [.42, -.2], lean: 8, f: [.12, .32, .56], u: [72, 5], r: [80, -4] }, { lean: -6, u: [-28, 14], r: [82, -4] }, { yaw: 60, pad: [[.26, .1], [.26, -.4]] }),
  facePull: m({ ...stand, u: [90, 6], r: [92, -4] }, { u: [62, 78], r: [142, 8] }, { yaw: 40 }),
  crunch: m({ p: [.11, 0], lean: -90, f: [.12, .07, .42] }, { lean: -58 }, { yaw: 60, time: 2.2 }),
  hangingRaise: m({ ...hang, u: [180, 12], r: [180, 4], t: [2, 2], s: [-8, 2] }, { t: [98, 3], s: [62, 2], lean: -10 }, { yaw: 55, anchor: [2.08, 0] }),
  jack: m({ ...stand, f: [.08, .07, 0], u: [0, 10], r: [0, 12] }, { p: [.85, 0], f: [.4, .07, 0], u: [0, 155], r: [0, 172] }, { yaw: 15, time: 1.1 }),
  run: m({ p: [.93, 0], lean: 9, t: [58, 2], s: [-38, 1], tL: [-18, 2], sL: [-72, 1], u: [-48, 8], r: [42, -8], uL: [38, 8], rL: [118, -14] },
    { t: [-18, 2], s: [-72, 1], tL: [58, 2], sL: [-38, 1], u: [38, 8], r: [118, -14], uL: [-48, 8], rL: [42, -8] }, { yaw: 60, time: .85 }),
};

// name | motion | gear | pattern | level | primary | secondary | equipment | steps
const rows = `
Back squat|squat|bar:back|squat|intermediate|quads|glutes,hamstrings,lower_back|barbell|Rest the bar across your upper back and brace.;Sit down between your hips until your thighs reach parallel.;Drive through mid-foot to stand.
Front squat|squat|bar:front|squat|advanced|quads|glutes,abs|barbell|Hold the bar on your front shoulders with elbows high.;Lower straight down, keeping your chest tall.;Stand without letting your elbows drop.
Goblet squat|squat|bell|squat|beginner|quads|glutes,abs|dumbbell|Hold one dumbbell upright against your chest.;Squat until your elbows pass inside your knees.;Push the floor away to stand.
Bodyweight squat|squat||squat|beginner|quads|glutes,hamstrings|bodyweight|Set your feet just outside your hips.;Lower under control with heels down.;Stand and squeeze your glutes.
Dumbbell split lunge|lunge|dumbbells|lunge|beginner|quads,glutes|hamstrings|dumbbell|Take a long staggered stance.;Drop your back knee toward the floor.;Push through the front foot to rise.
Barbell split lunge|lunge|bar:back|lunge|intermediate|quads,glutes|hamstrings|barbell|Set the bar on your back, then step into a split stance.;Lower straight down.;Drive up through the front heel.
Bulgarian split squat|split|dumbbells|lunge|intermediate|quads,glutes|hamstrings|dumbbell,bench|Rest your back foot on a bench.;Lower until your front thigh is near parallel.;Push up through the front foot.
Deadlift|deadlift|bar|hip_hinge|intermediate|glutes,hamstrings|lower_back,quads,traps_upper,forearms|barbell|Stand with the bar over mid-foot and grip it.;Brace and push the floor away.;Finish tall, then return the bar along your legs.
Romanian deadlift|hinge|bar|hip_hinge|intermediate|hamstrings|glutes,lower_back|barbell|Start tall with soft knees.;Push your hips back while the bar slides down your thighs.;Pull your hips through to stand.
Dumbbell Romanian deadlift|hinge|dumbbells|hip_hinge|beginner|hamstrings|glutes,lower_back|dumbbell|Hold the dumbbells in front of your thighs.;Hinge with a flat back until you feel a stretch.;Squeeze your glutes to return.
Kettlebell swing|swing|kettlebell|hip_hinge|intermediate|glutes|hamstrings,lower_back,delts_front|kettlebell|Hike the bell back between your legs.;Snap your hips forward.;Let the bell float to chest height and fall back.
Barbell hip thrust|thrust|bar:hip|hip_extension|intermediate|glutes|hamstrings|barbell,bench|Rest your shoulder blades on a bench, bar over your hips.;Drive your hips up until your torso is level.;Pause, then lower.
Glute bridge|bridge||hip_extension|beginner|glutes|hamstrings,abs|bodyweight|Lie down with knees bent and feet flat.;Press through your heels to lift your hips.;Lower slowly.
Standing calf raise|calf|dumbbells|plantar_flexion|beginner|calves||dumbbell|Stand tall with weight on the balls of your feet.;Rise as high as you can.;Lower slowly to a full stretch.
Leg extension|legExtension||knee_extension|beginner|quads||machine|Sit with your knees at the edge of the seat.;Straighten your legs.;Lower under control.
Lying leg curl|legCurl||knee_flexion|beginner|hamstrings|calves|machine|Lie face down with your knees just off the pad.;Curl your heels toward your glutes.;Return slowly.
Bench press|bench|bar|horizontal_push|intermediate|pecs|delts_front,triceps|barbell,bench|Lie back with your shoulder blades pulled together.;Lower the bar to your lower chest.;Press until your arms are straight.
Dumbbell bench press|bench|dumbbells|horizontal_push|beginner|pecs|delts_front,triceps|dumbbell,bench|Hold the dumbbells over your chest.;Lower them to chest level.;Press up without clashing them.
Incline dumbbell press|incline|dumbbells|incline_push|intermediate|pecs|delts_front,triceps|dumbbell,bench|Set the bench to about 45 degrees.;Lower the dumbbells beside your upper chest.;Press straight up.
Dumbbell fly|fly|dumbbells|chest_fly|intermediate|pecs|delts_front|dumbbell,bench|Start with the dumbbells above your chest.;Open your arms wide with soft elbows.;Bring them back together in an arc.
Push-up|pushup||horizontal_push|beginner|pecs|delts_front,triceps,abs|bodyweight|Set your hands just wider than your shoulders.;Lower your body in one straight line.;Push the floor away.
Mountain climber|climber||anti_extension|beginner|abs|quads,delts_front|bodyweight|Start at the top of a push-up.;Drive one knee toward your chest.;Switch legs quickly with your hips level.
Forearm plank|plank||anti_extension|beginner|abs|obliques,delts_front,glutes|bodyweight|Set your elbows under your shoulders.;Lift into a straight line from head to heels.;Hold and keep breathing.
Overhead press|overhead|bar|vertical_push|intermediate|delts_front|triceps,delts_lateral|barbell|Hold the bar at your collarbones.;Press up, moving your head around the bar.;Finish with the bar over mid-foot.
Seated dumbbell press|seatedPress|dumbbells|vertical_push|beginner|delts_front|triceps,delts_lateral|dumbbell,bench|Sit tall with the dumbbells at ear height.;Press overhead.;Lower to the start under control.
Lateral raise|lateral|dumbbells|lateral_raise|beginner|delts_lateral|traps_upper|dumbbell|Stand with the dumbbells at your sides.;Raise your arms out to shoulder height.;Lower slowly.
Front raise|front|dumbbells|front_raise|beginner|delts_front|delts_lateral|dumbbell|Hold the dumbbells in front of your thighs.;Lift them forward to shoulder height.;Lower without swinging.
Bent-over reverse fly|rearFly|dumbbells|reverse_fly|beginner|delts_rear|traps_mid|dumbbell|Hinge until your torso is nearly level.;Sweep your arms out to the sides.;Lower with control.
Dumbbell shrug|shrug|dumbbells|shrug|beginner|traps_upper|forearms|dumbbell|Stand tall with long arms.;Lift your shoulders toward your ears.;Pause, then lower.
Barbell curl|curl|bar|elbow_flexion|beginner|biceps|forearms|barbell|Hold the bar with palms forward.;Curl it up with your elbows still.;Lower to straight arms.
Dumbbell curl|curl|dumbbells|elbow_flexion|beginner|biceps|forearms|dumbbell|Stand with the dumbbells at your sides.;Curl both without swinging.;Lower slowly.
Cable triceps pushdown|pushdown|cable:high|elbow_extension|beginner|triceps|forearms|cable|Tuck your elbows to your sides.;Push the handle down until your arms are straight.;Return to elbow height.
Overhead triceps extension|overheadExtension|bell|elbow_extension|beginner|triceps||dumbbell|Hold one dumbbell overhead with both hands.;Bend your elbows to lower it behind your head.;Straighten your arms.
Skull crusher|skull|bar|elbow_extension|intermediate|triceps||barbell,bench|Lie back with the bar above your shoulders.;Bend only at the elbows, toward your forehead.;Extend to the start.
Parallel bar dip|dip|parallel|dip|intermediate|pecs,triceps|delts_front|parallel_bars|Support yourself on straight arms.;Lean slightly and bend your elbows.;Press back to the top.
Pull-up|pullup|fixedbar|vertical_pull|intermediate|lats|biceps,traps_lower|pull_up_bar|Hang from the bar with straight arms.;Pull your elbows down to your ribs.;Lower to a full hang.
Lat pulldown|pulldown|bar:cable|vertical_pull|beginner|lats|biceps,traps_lower|cable|Sit and hold the bar wider than your shoulders.;Pull it to your upper chest.;Let it rise slowly.
Barbell row|row|bar|horizontal_pull|intermediate|lats,traps_mid|biceps,delts_rear,lower_back|barbell|Hinge with a flat back and hang the bar.;Pull it to your lower ribs.;Lower until your arms are long.
Dumbbell row|row|dumbbells|horizontal_pull|beginner|lats,traps_mid|biceps,delts_rear|dumbbell|Hinge forward with the dumbbells under your shoulders.;Row your elbows toward your hips.;Lower with control.
Seated cable row|seatedRow|cable:front|horizontal_pull|beginner|traps_mid,lats|biceps,delts_rear|cable|Sit tall with a slight knee bend.;Pull the handle to your waist.;Reach forward without rounding.
Face pull|facePull|cable:face|horizontal_pull|beginner|delts_rear|traps_mid,traps_upper|cable|Set the cable at face height.;Pull toward your face with elbows wide.;Return slowly.
Crunch|crunch||trunk_flexion|beginner|abs|obliques|bodyweight|Lie down with your knees bent.;Curl your shoulders off the floor.;Lower one segment at a time.
Hanging knee raise|hangingRaise|fixedbar|hip_flexion|intermediate|abs|obliques,forearms|pull_up_bar|Hang with your shoulders engaged.;Lift your knees past your hips.;Lower without swinging.
Jumping jack|jack||cardio|beginner||calves,delts_lateral,quads|bodyweight|Stand with your feet together.;Jump your feet out as your arms go overhead.;Jump back in.
Running|run||cardio|beginner||quads,hamstrings,calves,glutes|bodyweight|Lean slightly from the ankles.;Land under your hips.;Swing your arms in time with your legs.`;

const list = text => text ? text.split(',') : [];
export const exercises = rows.trim().split('\n').map(line => {
  const [name, motion, gear, pattern, level, primary, secondary, equipment, steps] = line.split('|');
  return { id: name.toLowerCase().replace(/[^a-z]+/g, '_'), name, motion, gear, pattern, level,
    primary: list(primary), secondary: list(secondary), equipment: list(equipment), steps: steps.split(';') };
});

export const muscles = { quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', adductors: 'Adductors', pecs: 'Chest', lats: 'Lats',
  traps_upper: 'Upper traps', traps_mid: 'Mid traps', traps_lower: 'Lower traps', lower_back: 'Lower back', delts_front: 'Front delts',
  delts_lateral: 'Side delts', delts_rear: 'Rear delts', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques' };
export const label = id => { const text = muscles[id] ?? String(id ?? '').replaceAll('_', ' '); return text.charAt(0).toUpperCase() + text.slice(1); };
