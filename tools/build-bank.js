#!/usr/bin/env node
// Builds the ScaleFables puzzle bank: node tools/build-bank.js
//
// Every daily puzzle is one piece of code (or a task diagram, or a program description) with two
// or three linked questions, answered in turn: Big-O (how the steps grow), Memory (how the space
// grows) and Speedup (what more processors do). Unlimited puzzles ask one question each.
//
// Nothing is asserted by hand. tools/measure.py runs each snippet at several sizes and fits its
// growth; a scenario is dropped if any claim disagrees with the measurement: its growth, its
// memory, whether its fix really grows more slowly, and whether its loop gives the same result
// when its iterations run in a shuffled order (independent) or not (a chain). Task diagrams and
// serial fractions are worked out exactly.

'use strict';
const { execFileSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const Fables = require('../fables-core/fables.js');
const { SCENARIOS } = require('./scenarios.js');
const { POOLS } = require('./pools/index.js');

const SEED = 'scalefables-v1';
const FIRST_MONDAY = '2026-11-23';
const WEEKS = 4;
const ROOT = join(__dirname, '..');

// ---------- seeded random numbers
function rng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const shuffle = (arr) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return { next, int, shuffle, pick: (arr) => arr[int(0, arr.length - 1)] };
}

// ---------- growth classes
const RANK = ['1', 'log n', 'n', 'n log n', 'n^2', 'n^3', '2^n'];
const LABEL = { 1: 'O(1)', 'log n': 'O(log n)', n: 'O(n)', 'n log n': 'O(n log n)', 'n^2': 'O(n²)', 'n^3': 'O(n³)', '2^n': 'O(2ⁿ)' };
const WORDS = { 1: 'constant', 'log n': 'logarithmic', n: 'linear', 'n log n': 'n log n', 'n^2': 'quadratic', 'n^3': 'cubic', '2^n': 'exponential' };
const DEFAULT_SIZES = { ops: { '2^n': [12, 14, 16, 18, 20], 'n^3': [8, 16, 24, 32, 48], 'n^2': [32, 64, 128, 256, 512] }, mem: { 'n^2': [32, 64, 128, 256, 512] } };
const sizesFor = (kind, cls, own) => own ?? DEFAULT_SIZES[kind][cls] ?? (kind === 'ops' ? [64, 128, 256, 512, 1024] : [1000, 2000, 4000, 8000, 16000]);
const fmt = (x) => x.toLocaleString('en-US');
// Memory sizes: big enough to see growth over fixed overhead, small enough to run quickly.
// Linear memory needs a few thousand items to show over the fixed overhead.
function memSizesFor(spec) {
  if (spec.memSizes) return spec.memSizes;
  if (spec.memory === 'n^2') return sizesFor('ops', spec.compute, spec.sizes);
  if (RANK.indexOf(spec.compute) > RANK.indexOf('n^2')) return sizesFor('ops', spec.compute, spec.sizes);
  if (spec.compute === 'n^2') return [256, 512, 1024, 2048, 4096];
  return sizesFor('mem', spec.memory);
}

// ---------- measuring
// Results are cached by what was measured, so a scenario drawn again with the same values is
// not measured twice.
const CACHE = new Map();
function measureAll(jobs) {
  const keyOf = (j) => JSON.stringify([j.code, j.sizes, j.measure]);
  const todo = jobs.filter((j) => !CACHE.has(keyOf(j)));
  if (todo.length) {
    const started = Date.now();
    const out = JSON.parse(execFileSync('python3', ['-I', join(__dirname, 'measure.py')], { input: JSON.stringify(todo), maxBuffer: 1 << 26 }));
    if (process.env.DEBUG) console.error(`${todo.map((j) => j.key).join(', ')}: ${Date.now() - started} ms`);
    for (const j of todo) CACHE.set(keyOf(j), out[j.key]);
  }
  return Object.fromEntries(jobs.map((j) => [j.key, CACHE.get(keyOf(j))]));
}

// setup(n) builds the input (not measured); target(...) runs the snippet (measured).
function harness(lines, call) {
  const m = /^(\w+)\((.*)\)$/.exec(call);
  return `${lines.join('\n')}\n\ndef setup(n):\n    return (${m[2]},)\n\ndef target(*args):\n    return ${m[1]}(*args)\n`;
}
// The order test: the main loop's iterable is wrapped in ORDER(...), which the harness shuffles.
function withOrder(lines, lineIndex) {
  const m = /^(\s*for\s+.+?\s+in\s+)(.+):\s*$/.exec(lines[lineIndex]);
  if (!m) throw new Error(`Not a for loop: ${lines[lineIndex]}`);
  return lines.map((l, i) => (i === lineIndex ? `${m[1]}ORDER(${m[2]}):` : l));
}

// Other names for each function, so a scenario that comes back reads freshly.
const NAMES = {
  ends: ['ends', 'first_plus_last', 'edge_sum'],
  levels_total: ['levels_total', 'total_depth', 'halving_steps'],
  triples: ['triples', 'count_triples', 'three_way'],
  prefix_sums: ['prefix_sums', 'running_totals', 'cumulative'],
  reversed_list: ['reversed_list', 'backwards', 'flip_order'],
  scaled: ['scaled', 'normalize', 'as_share_of_max'],
  total_by_slicing: ['total_by_slicing', 'sum_by_chopping', 'peel_and_add'],
  repeated: ['repeated', 'duplicates', 'seen_twice'],
  drain: ['drain', 'empty_queue', 'serve_all'],
  running_totals: ['running_totals', 'totals_so_far', 'progress_sums'],
  make_grid: ['make_grid', 'blank_table', 'zero_matrix'],
  all_pairs: ['all_pairs', 'pairings', 'every_pair'],
  squares: ['squares', 'square_list', 'squared'],
  sum_squares: ['sum_squares', 'square_total', 'add_squares'],
  balance_after: ['balance_after', 'savings', 'grow_balance'],
  fingerprint: ['fingerprint', 'checksum', 'mix_values'],
};

function draw(scenario, label, attempt) {
  const r = rng(`${SEED}:${label}:${attempt}`);
  let spec = scenario.make(r);
  const base = spec; // measured as written; renaming the function cannot change how it scales
  const original = /def (\w+)\(/.exec(spec.lines[0])[1];
  if (NAMES[original] && original !== 'fib') {
    const name = NAMES[original][(attempt + r.int(0, 2)) % NAMES[original].length];
    const swap = (t) => t.replace(new RegExp(`\\b${original}\\b`, 'g'), name);
    spec = { ...spec, title: swap(spec.title), lines: spec.lines.map(swap), call: swap(spec.call), ...(spec.culprit && { culprit: { ...spec.culprit, fixLines: spec.culprit.fixLines.map(swap) } }) };
  }
  return { scenario, label, r, spec, base, display: spec.lines.map(spec.display ?? ((l) => l)) };
}

function jobsFor(d) {
  const { base: spec, label } = d;
  const jobs = [{ key: `${label}:ops`, code: harness(spec.lines, spec.call), sizes: sizesFor('ops', spec.compute, spec.sizes), measure: 'ops' }];
  if (spec.memory) jobs.push({ key: `${label}:mem`, code: harness(spec.lines, spec.call), sizes: memSizesFor(spec), measure: 'mem' });
  if (spec.culprit) jobs.push({ key: `${label}:fix`, code: harness(spec.culprit.fixLines, spec.call), sizes: sizesFor('ops', spec.compute, spec.sizes), measure: 'ops' });
  // The order check needs only a modest size: the second of the code's own step sizes.
  if (spec.parallel) jobs.push({ key: `${label}:order`, code: harness(withOrder(spec.lines, spec.parallel.line), spec.call), sizes: [sizesFor('ops', spec.compute, spec.sizes)[1]], measure: 'order' });
  return jobs;
}

// Checks every claim; returns the measurements, or why the scenario fails.
function verify(d, res) {
  const { spec, label } = d;
  const ops = res[`${label}:ops`];
  if (ops.class !== spec.compute) return { fail: `steps measured ${ops.class}, claimed ${spec.compute}` };
  const m = { ops };
  if (spec.memory) {
    m.mem = res[`${label}:mem`];
    if (m.mem.class !== spec.memory) return { fail: `memory measured ${m.mem.class}, claimed ${spec.memory}` };
  }
  if (spec.culprit) {
    m.fix = res[`${label}:fix`];
    if (m.fix.class !== spec.culprit.fixed || RANK.indexOf(m.fix.class) >= RANK.indexOf(spec.compute)) return { fail: `fix measured ${m.fix.class}` };
  }
  if (spec.parallel) {
    const same = res[`${label}:order`].same;
    if (same !== (spec.parallel.kind === 'independent')) return { fail: `shuffled loop ${same ? 'matched' : 'changed'}, claimed ${spec.parallel.kind}` };
  }
  return { measured: m };
}

// "Measured: at 64 items, 4,160 steps; at 1,024 items, 1,049,600 (×252 for ×16 the items)."
function evidence(sizes, values, unit) {
  const [n0, n1] = [sizes[0], sizes[sizes.length - 1]];
  const [v0, v1] = [values[0], values[values.length - 1]];
  const ratio = v1 / v0;
  return `Measured: n = ${fmt(n0)} took ${fmt(v0)} ${unit}, n = ${fmt(n1)} took ${fmt(v1)} (×${ratio >= 10 ? fmt(Math.round(ratio)) : ratio.toFixed(1)} for ×${fmt(n1 / n0)} the input).`;
}

// ---------- questions

function classChoices(r, correct, pool = RANK) {
  const others = pool.filter((c) => c !== correct).sort((a, b) => Math.abs(RANK.indexOf(a) - RANK.indexOf(correct)) - Math.abs(RANK.indexOf(b) - RANK.indexOf(correct)));
  const picks = r.shuffle([correct, ...others.slice(0, 3)]);
  return { choices: picks.map((c) => ({ cls: c, label: LABEL[c] })), answer: picks.indexOf(correct) };
}

const SPEEDUP_SHAPES = {
  linear: 'Keeps speeding up as processors are added',
  levels: 'Speeds up at first, then levels off',
  flat: 'Does not speed up at all',
};

const Q = {
  compute(d, m) {
    const { choices, answer } = classChoices(d.r, d.spec.compute);
    return {
      label: 'Big-O', kind: 'curve', lens: 'compute', prompt: `As n grows, how does the number of steps grow?`, choices, answer,
      explanation: `${d.spec.why.compute} That is ${LABEL[d.spec.compute]}, ${WORDS[d.spec.compute]}. ${evidence(m.ops.sizes ?? sizesFor('ops', d.spec.compute, d.spec.sizes), m.ops.values, 'steps')}`,
    };
  },
  memory(d, m) {
    const { choices, answer } = classChoices(d.r, d.spec.memory, ['1', 'log n', 'n', 'n^2']);
    return {
      label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'As n grows, how does the memory it needs grow?', choices, answer,
      explanation: `${d.spec.why.memory} That is ${LABEL[d.spec.memory]}. ${d.spec.memory === '1'
        ? `Measured: it never needed more than ${fmt(Math.max(...m.mem.values))} extra bytes, from n = ${fmt(memSizesFor(d.base)[0])} to n = ${fmt(memSizesFor(d.base).at(-1))}.`
        : evidence(memSizesFor(d.base), m.mem.values, 'bytes at most')}`,
    };
  },
  culprit(d, m) {
    return {
      label: 'Big-O', kind: 'culprit', lens: 'compute', prompt: `This runs in ${LABEL[d.spec.compute]} time. Tap the line that makes it slow.`,
      answer: d.spec.culprit.line,
      explanation: `${d.spec.why.compute} Fix: ${d.spec.culprit.fixText} Measured, the fix grows as ${LABEL[m.fix.class]} instead of ${LABEL[d.spec.compute]}.`,
    };
  },
  speedup(d) {
    const keys = ['linear', 'levels', 'flat'];
    const order = d.r.shuffle(keys);
    const correct = d.spec.parallel.kind === 'independent' ? 'linear' : 'flat';
    return {
      label: 'Speedup', kind: 'speedup', lens: 'parallel', prompt: `If the loop on line ${d.spec.parallel.line + 1} were shared across more and more processors, what would happen for a big n?`,
      choices: order.map((k) => ({ shape: k, label: SPEEDUP_SHAPES[k] })), answer: order.indexOf(correct), highlight: d.spec.parallel.line,
      explanation: `${d.spec.why.parallel} Checked by running the loop's iterations in a shuffled order: the result ${correct === 'linear' ? 'stayed the same, so they do not depend on each other' : 'changed, so each iteration depends on the one before'}.${d.spec.why.further ? ` ${d.spec.why.further}` : ''}`,
      // Further reading, shown after the moral by FablesCore 0.14.0 and later (issue #30).
      ...(d.spec.learnMore ? { learnMore: d.spec.learnMore } : {}),
    };
  },
};

// ---------- task diagrams (work and span)

function diagram(r, size) {
  const letters = 'ABCDEFGH'.slice(0, size);
  const layers = [];
  let i = 0;
  while (i < size) {
    const width = Math.min(size - i, r.int(1, 3));
    layers.push(letters.slice(i, i + width).split(''));
    i += width;
  }
  const tasks = letters.split('').map((id) => ({ id, time: r.int(1, 6), after: [] }));
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  for (let l = 1; l < layers.length; l++) {
    for (const id of layers[l]) {
      const prev = r.shuffle(layers[l - 1]).slice(0, r.int(1, layers[l - 1].length));
      byId[id].after = prev;
    }
  }
  return { tasks, layers };
}

function finishTimes(tasks, override = {}) {
  const done = {};
  for (const t of tasks) done[t.id] = Math.max(0, ...t.after.map((p) => done[p])) + (override[t.id] ?? t.time);
  return done;
}
const span = (tasks, override) => Math.max(...Object.values(finishTimes(tasks, override)));
const work = (tasks) => tasks.reduce((s, t) => s + t.time, 0);

function diagramPuzzle(r, size) {
  for (let tries = 0; tries < 200; tries++) {
    const { tasks, layers } = diagram(r, size);
    if (layers.length < 3) continue;
    const S = span(tasks);
    const W = work(tasks);
    // Halving which one task shortens the whole job most? Must be one clear answer, and not
    // simply the longest task (that would make it a lookup, not a judgment).
    const gains = tasks.map((t) => S - span(tasks, { [t.id]: t.time / 2 }));
    const best = Math.max(...gains);
    if (best <= 0 || gains.filter((g) => g === best).length !== 1) continue;
    const longest = Math.max(...tasks.map((t) => t.time));
    const answerTask = gains.indexOf(best);
    if (tasks[answerTask].time === longest && tasks.filter((t) => t.time === longest).length === 1) continue;
    const limit = Math.round((W / S) * 10) / 10;
    const widest = Math.max(...layers.map((l) => l.length));
    const options = [...new Set([limit, widest, tasks.length, Math.round((W / longest) * 10) / 10])];
    if (options.length < 4 || limit <= 1.05) continue;
    return { tasks, layers, W, S, gains, answerTask, limit, options };
  }
  throw new Error('No good diagram');
}

function diagramQuestions(r, size) {
  const p = diagramPuzzle(r, size);
  const path = criticalPath(p.tasks);
  const context = { kind: 'diagram', tasks: p.tasks, layers: p.layers };
  const order = r.shuffle(p.options);
  return {
    context,
    critical: {
      label: 'Span', kind: 'critical', lens: 'parallel', prompt: 'With as many processors as you like, which one task would you make twice as fast to finish soonest?',
      choices: p.tasks.map((t) => ({ task: t.id, label: `${t.id} (${t.time})` })), answer: p.answerTask,
      explanation: `Tasks that do not wait on each other can run at once, so the job takes as long as its longest chain: ${path.join(' → ')}, ${p.S} units. Halving ${p.tasks[p.answerTask].id} cuts that to ${p.S - p.gains[p.answerTask]}. Speeding up a task off the longest chain changes nothing.`,
    },
    limit: {
      label: 'Speedup', kind: 'limit', lens: 'parallel', prompt: 'With unlimited processors, about how many times faster can the whole job finish than on one processor?',
      choices: order.map((v) => ({ value: v, label: `${v}×` })), answer: order.indexOf(p.limit),
      explanation: `On one processor the job takes all its work: ${p.W} units. With unlimited processors it still takes its longest chain: ${p.S}. The best speedup is ${p.W} ÷ ${p.S} ≈ ${p.limit}×, however many processors you add.`,
    },
    inputs: { tasks: p.tasks.length, layers: p.layers.length },
  };
}

function criticalPath(tasks) {
  const done = finishTimes(tasks);
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  let id = Object.keys(done).reduce((a, b) => (done[b] > done[a] ? b : a));
  const path = [id];
  while (byId[id].after.length) {
    id = byId[id].after.reduce((a, b) => (done[b] > done[a] ? b : a));
    path.unshift(id);
  }
  return path;
}

// ---------- serial fraction (Amdahl)

const amdahl = (f, p) => 1 / (f + (1 - f) / p);

function serialQuestions(r) {
  const pct = r.pick([50, 25, 20, 10]);
  const f = pct / 100;
  const max = Math.round(1 / f);
  const job = r.pick(['A climate model', 'A photo-processing job', 'A genome search', 'A grading script']);
  const part = r.pick(['reading its input file', 'setting up', 'writing the final report', 'merging the results']);
  const context = { kind: 'program', text: `${job} spends ${pct}% of its one-processor time ${part}, which cannot be split up. The other ${100 - pct}% is a loop whose iterations are independent.` };
  const limits = r.shuffle([...new Set([max, Math.round((1 / (1 - f)) * 10) / 10, max * 2, 'no limit'])]).slice(0, 4);
  if (!limits.includes(max)) limits[0] = max;
  const curveOptions = r.shuffle([...new Set([max, max * 2, Math.max(2, Math.round(max / 2)), 64])]).slice(0, 3);
  if (!curveOptions.includes(max)) curveOptions[0] = max;
  return {
    context,
    limit: {
      label: 'Speedup', kind: 'limit', lens: 'parallel', prompt: 'With unlimited processors, what is the most this job can speed up?',
      choices: limits.map((v) => ({ value: v, label: v === 'no limit' ? 'No limit' : `${v}×` })), answer: limits.indexOf(max),
      explanation: `Even if the loop took no time at all, the ${pct}% that cannot be split remains, so the job can never run more than 100 ÷ ${pct} = ${max}× faster (Amdahl's law). With 16 processors it reaches only ${amdahl(f, 16).toFixed(1)}×.`,
    },
    curve: {
      label: 'Speedup', kind: 'amdahl', lens: 'parallel', prompt: 'Which picture shows its speedup as processors are added, from 1 to 64?',
      choices: curveOptions.map((lim) => ({ limit: lim, label: `Levels off near ${lim}×` })), answer: curveOptions.indexOf(max),
      explanation: `Speedup with p processors is 1 ÷ (${f} + ${(1 - f).toFixed(2)} ÷ p): ${amdahl(f, 4).toFixed(1)}× at 4, ${amdahl(f, 16).toFixed(1)}× at 16, ${amdahl(f, 64).toFixed(1)}× at 64, creeping toward ${max}×.`,
    },
    inputs: { serialPct: pct },
  };
}

// ---------- drawing verified scenarios

const byKey = Object.fromEntries(SCENARIOS.map((s) => [s.key, s]));
const pool = (filter) => SCENARIOS.filter(filter);

// Draw and verify; returns { d, m }. Retries with new values if a draw fails or repeats.
function verified(key, label, seen) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const d = draw(byKey[key], label, attempt);
    const fp = JSON.stringify(d.display);
    if (seen.has(fp)) continue;
    const res = measureAll(jobsFor(d));
    const v = verify(d, res);
    if (v.fail) throw new Error(`${key}: ${v.fail}`); // a scenario's claim is wrong: fix the scenario
    seen.add(fp);
    v.measured.ops.sizes = sizesFor('ops', d.spec.compute, d.spec.sizes);
    return { d, m: v.measured };
  }
  return null;
}

const codeContext = (d) => ({ kind: 'code', title: d.spec.title, lines: d.display, call: d.spec.call });
const nesting = (lines) => Math.max(...lines.map((l) => Math.floor((l.length - l.trimStart().length) / 4)));

function part(base, q, extra = {}) {
  return { ...base, ...q, ...extra };
}

// ---------- the daily plan: what each weekday asks (the ramp is in the composition)
// Monday and Tuesday: one piece of code, Big-O then a light parallel question.
// Wednesday: a hidden cost (tap the culprit), then memory. Thursday: all three lenses.
// Friday: a task diagram (span, then speedup limit). Saturday: a serial fraction.
// Sunday capstone: a hidden cost with all three lenses.

const LEVEL_SCORE = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 8 };

function dayFor(level, w, seen, r, weekUsed) {
  const label = `w${w}-L${level}`;
  let context;
  let parts;
  let inputs;
  const concepts = new Set();
  if (level <= 2 || level === 4 || level === 7) {
    const want = level === 1 ? (s) => s.level === 1 && s.make(rng('probe')).parallel
      : level === 2 ? (s) => s.level === 2 && ['growth', 'space'].includes(s.concept)
        : level === 4 ? (s) => s.level >= 2 && s.make(rng('probe')).memory && s.make(rng('probe')).parallel && !s.make(rng('probe')).culprit
          : (s) => s.make(rng('probe')).culprit && s.make(rng('probe')).memory && s.make(rng('probe')).parallel;
    const options = r.shuffle(pool(want)).filter((s) => !weekUsed.has(s.key));
    let got = null;
    for (const s of options) if ((got = verified(s.key, `${label}-${s.key}`, seen))) break;
    const { d, m } = got;
    weekUsed.add(d.scenario.key);
    concepts.add(d.scenario.concept);
    context = codeContext(d);
    if (level === 7) parts = [Q.culprit(d, m), Q.memory(d, m), Q.speedup(d)];
    else if (level === 4) parts = [Q.compute(d, m), Q.memory(d, m), Q.speedup(d)];
    else if (level === 1) parts = [Q.compute(d, m), Q.speedup(d)];
    else parts = [Q.compute(d, m), d.spec.memory ? Q.memory(d, m) : Q.speedup(d)];
    parts[parts.length - 1].moral = d.spec.moral;
    inputs = { nesting: nesting(d.display), hidden: d.spec.culprit && level === 7 ? 1 : 0 };
  } else if (level === 3) {
    const options = r.shuffle(pool((s) => s.make(rng('probe')).culprit && s.make(rng('probe')).memory && ['hidden', 'redundant'].includes(s.concept))).filter((s) => !weekUsed.has(s.key));
    let got = null;
    for (const s of options) if ((got = verified(s.key, `${label}-${s.key}`, seen))) break;
    const { d, m } = got;
    weekUsed.add(d.scenario.key);
    concepts.add(d.scenario.concept);
    context = codeContext(d);
    parts = [Q.culprit(d, m), Q.memory(d, m)];
    parts[1].moral = d.spec.moral;
    inputs = { nesting: nesting(d.display), hidden: 1 };
  } else if (level === 5) {
    const q = diagramQuestions(rng(`${SEED}:${label}`), r.int(6, 8));
    concepts.add('workspan');
    context = q.context;
    parts = [q.critical, { ...q.limit, moral: 'A job is only as fast as its longest chain of waiting.' }];
    inputs = { nesting: q.inputs.layers, hidden: 0 };
  } else {
    const q = serialQuestions(rng(`${SEED}:${label}`));
    concepts.add('speedup');
    context = q.context;
    parts = [q.limit, { ...q.curve, moral: 'The part that cannot be split sets the ceiling on speedup.' }];
    inputs = { nesting: 0, hidden: 0 };
  }
  const lenses = new Set(parts.map((p) => p.lens)).size;
  const difficultyInputs = { level: LEVEL_SCORE[level], lenses, parallel: parts.some((p) => p.lens === 'parallel') ? 1 : 0, questions: parts.length, ...inputs };
  // Level dominates, so Monday to Saturday always climb; structure adds less than one level.
  const difficulty = Fables.difficultyScore(difficultyInputs, { level: 1, lenses: 0.1, parallel: 0.1, questions: 0.1, nesting: 0.05, hidden: 0.15 });
  return { context, parts, difficulty, difficultyInputs, concepts: [...concepts], capstone: level === 7 };
}

// ---------- unlimited: one question each

function unlimitedPuzzles(seen) {
  const r = rng(`${SEED}:unlimited`);
  const out = [];
  const levelOf = (s) => s.level;
  const push = (concept, level, context, q, moral) => out.push({ concept, level, context, ...q, moral, difficulty: level });
  const scenariosWith = (pred) => SCENARIOS.filter((s) => pred(s.make(rng('probe'))));
  const plan = [
    ['compute', 18, () => true],
    ['memory', 10, (spec) => spec.memory],
    ['culprit', 10, (spec) => spec.culprit],
    ['speedup', 8, (spec) => spec.parallel],
  ];
  for (const [kind, count, pred] of plan) {
    const list = scenariosWith(pred);
    for (let k = 0; k < count; k++) {
      const s = list[k % list.length];
      const got = verified(s.key, `u-${kind}-${k}`, seen) ?? verified(s.key, `u-${kind}-${k}-b`, seen);
      if (!got) continue;
      const q = Q[kind](got.d, got.m);
      push(s.concept === 'space' && kind === 'memory' ? 'space' : kind === 'speedup' ? 'speedup' : s.concept, levelOf(s), codeContext(got.d), q, got.d.spec.moral);
    }
  }
  // Order them: three snippets with different measured growth, slowest-growing first.
  const orderSeen = new Set();
  for (let k = 0; k < 12; k++) {
    const rr = rng(`${SEED}:u-order-${k}`);
    const picks = [];
    for (const s of rr.shuffle(SCENARIOS)) {
      if (picks.length === 3) break;
      const spec = s.make(rng('probe'));
      if (picks.some((p) => p.d.spec.compute === spec.compute) || spec.compute === '2^n') continue;
      const got = verified(s.key, `u-order-${k}-${s.key}`, orderSeen);
      if (got) picks.push(got);
    }
    if (picks.length < 3) continue;
    const correct = [...picks].sort((a, b) => RANK.indexOf(a.d.spec.compute) - RANK.indexOf(b.d.spec.compute));
    // Never show them already in order: that would give the answer away.
    if (picks.every((p, i) => p === correct[i])) picks.push(picks.shift());
    push('growth', 2 + (k % 2), { kind: 'snippets' }, {
      label: 'Big-O', kind: 'order', lens: 'compute',
      prompt: 'Tap these in order, from the one whose steps grow slowest as n grows to the one that grows fastest.',
      choices: picks.map((p) => ({ title: p.d.spec.title, lines: p.d.display, cls: p.d.spec.compute, call: p.d.spec.call })),
      answer: correct.map((p) => picks.indexOf(p)),
      explanation: `Slowest to fastest: ${correct.map((p) => `${/def (\w+)/.exec(p.d.display[0])[1]} ${LABEL[p.d.spec.compute]}`).join(', then ')}. Each growth was measured by running the code at several sizes.`,
    }, 'Compare the shapes of growth, not how long the code looks.');
  }
  // Task diagrams fill the pool up to 60, leaving room for six serial-fraction puzzles.
  for (let k = 0; out.length < 54; k++) {
    const q = diagramQuestions(rng(`${SEED}:u-diagram-${k}`), 6 + (k % 3));
    const pick = k % 2 ? q.limit : q.critical;
    push('workspan', 1 + (k % 3), q.context, pick, 'A job is only as fast as its longest chain of waiting.');
  }
  for (let k = 0; k < 6; k++) {
    const q = serialQuestions(rng(`${SEED}:u-serial-${k}`));
    push('speedup', 2 + (k % 2), q.context, k % 2 ? q.curve : q.limit, 'The part that cannot be split sets the ceiling on speedup.');
  }
  return out;
}

// ---------- pools: later material, a few weeks each (see tools/pools/index.js)

function poolPlan(pool) {
  const tools = {
    rng, seed: `${SEED}:pool:${pool.key}`, weeks: pool.weeks,
    raw: measureAll, harness,
    // { key, lines, call } -> { key: { reads, writes, steps, result } } for each pass of the loop
    measureAll: (jobs) => measureAll(jobs.map((j) => ({ key: j.key, code: harness(j.lines, j.call), sizes: [32, 96], measure: 'data' }))),
  };
  const { days, unlimited } = pool.plan(tools);
  if (days.length !== pool.weeks * 7) throw new Error(`${pool.key}: ${days.length} days for ${pool.weeks} weeks`);
  return {
    days: days.map(({ level, context, parts }) => {
      const difficultyInputs = { level: LEVEL_SCORE[level], lenses: new Set(parts.map((p) => p.lens)).size, parallel: 0, questions: parts.length, nesting: 0, hidden: 0 };
      const difficulty = Fables.difficultyScore(difficultyInputs, { level: 1, lenses: 0.1, parallel: 0.1, questions: 0.1, nesting: 0.05, hidden: 0.15 });
      return { context, parts, difficulty, difficultyInputs, concepts: [pool.concept], capstone: level === 7, pool: pool.key };
    }),
    unlimited: unlimited.map((u) => ({ concept: pool.concept, pool: pool.key, level: u.level, context: u.context, ...u.question, moral: u.moral, difficulty: u.level })).sort((a, b) => a.level - b.level),
  };
}


// ---------- clarity passes, applied to every puzzle (issue #24)

// Shared updates in a loop: a running total or count kept outside the loop (`count += 1`,
// `t = t + a[i]`) or one shared list appended to. Splitting such a loop across processors is
// only safe as a reduction (each keeps its own partial result, combined at the end); everyone
// updating the one variable at once is a race. Returns [{ name, how: 'sum' | 'list' }].
function sharedUpdates(lines, loopLine) {
  const indent = (l) => l.match(/^ */)[0].length;
  if (loopLine < 0 || !lines[loopLine]) return [];
  const depth = indent(lines[loopLine]);
  const before = new Set(lines.slice(0, loopLine).map((l) => /^\s+(\w+)\s*=[^=]/.exec(l)?.[1]).filter(Boolean));
  const body = [];
  for (const l of lines.slice(loopLine + 1)) {
    if (l.trim() && indent(l) <= depth) break;
    body.push(l);
  }
  const found = new Map();
  for (const l of body) {
    let m;
    if ((m = /^\s+(\w+)\s*[-+*]=/.exec(l)) && before.has(m[1])) found.set(m[1], 'sum');
    else if ((m = /^\s+(\w+)\s*=\s*(.*)$/.exec(l)) && before.has(m[1]) && new RegExp(`\\b${m[1]}\\b`).test(m[2])) found.set(m[1], 'sum');
    else if ((m = /^\s+(\w+)\.(append|extend)\(/.exec(l)) && before.has(m[1])) found.set(m[1], 'list');
  }
  return [...found].map(([name, how]) => ({ name, how }));
}

const listNames = (xs) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

// "each keeping its own partial count, with the partial counts added together at the end"
function reductionClause(shared, who) {
  const sums = shared.filter((s) => s.how === 'sum').map((s) => s.name);
  const lists = shared.filter((s) => s.how === 'list').map((s) => s.name);
  const bits = [];
  if (sums.length) bits.push(`each ${who} keeping its own partial ${listNames(sums)}, added together at the end`);
  if (lists.length) bits.push(`each ${who} building its own part of ${listNames(lists)}, joined in order at the end`);
  return bits.join(', and ');
}

function raceNote(shared) {
  const sums = shared.filter((s) => s.how === 'sum').map((s) => s.name);
  const lists = shared.filter((s) => s.how === 'list').map((s) => s.name);
  const one = sums.length ? `If every processor updated the one shared ${listNames(sums)} directly, two updates at the same moment could collide and one would be lost (a race).`
    : `If every processor appended to the one shared ${listNames(lists)} directly, appends could collide or land out of order (a race).`;
  return `${one} Keeping partial results and combining them at the end, a reduction, avoids that and keeps the answer right.`;
}

// Every question that asks about n says what n is. Code whose title does not already use n gets
// one sentence from its parameters: n is the length of the input list.
function defineN(title, lines) {
  if (!title || !lines?.length || /\bn\b/.test(title)) return title;
  const params = (/def \w+\(([^)]*)\)/.exec(lines[0])?.[1] ?? '').split(',').map((x) => x.trim()).filter((x) => x && !x.includes('='));
  const lists = params.filter((x) => x !== 'n');
  if (!lists.length) return title;
  const what = params.includes('n') ? `Here n is the length of ${lists.length === 1 ? `the list ${lists[0]}` : `the lists ${listNames(lists)}`}.` : `Here n is len(${lists[0]}), the number of items in the list.`;
  const cut = title.search(/\.\s/);
  return cut < 0 ? `${title} ${what}` : `${title.slice(0, cut + 1)} ${what}${title.slice(cut + 1)}`;
}


// What the code is given, in words, from the call it is measured with, so it is always true:
// "Input: items is a list of the n whole numbers 0, 1, 2, …, n − 1." (issue #5)
function describeArg(arg) {
  const r = /^make_list\(range\((.+)\)\)$/.exec(arg);
  if (r) {
    const parts = r[1].split(',').map((x) => x.trim());
    const [lo, hi] = parts.length === 1 ? ['0', parts[0]] : parts;
    const top = { n: 'n − 1', 'n * n': 'n² − 1', 'n + 1': 'n', 'n + 3': 'n + 2' }[hi];
    const count = { 'n|0': 'n', 'n * n|0': 'n × n', 'n + 1|1': 'n', 'n + 3|1': 'n + 2' }[`${hi}|${lo}`];
    if (!top || !count) throw new Error(`describeInput: no wording for ${arg}`);
    return `a list of the ${count} whole numbers ${lo}, ${Number(lo) + 1}, …, ${top}`;
  }
  if (arg === 'make_list(scrambled(n))') return 'a list of the n whole numbers 0, 1, …, n − 1 in a scrambled order';
  if (arg === 'make_list([i // 2 for i in range(n)])') return 'a list of n whole numbers in which each value appears twice in a row (0, 0, 1, 1, 2, 2, and so on)';
  throw new Error(`describeInput: no wording for ${arg}`);
}

function describeInput(call, lines) {
  const args = /^\w+\((.*)\)$/.exec(call)[1].split(/,(?![^(\[]*[)\]])/).map((x) => x.trim());
  const params = (/def \w+\(([^)]*)\)/.exec(lines[0])?.[1] ?? '').split(',').map((x) => x.trim().replace(/=.*/, ''));
  const said = args.map((a, i) => (a === 'n' ? null : `${params[i]} is ${describeArg(a)}`)).filter(Boolean);
  if (!said.length) return null;
  const same = said.length > 1 && said.every((x) => x.replace(/^\w+ is /, '') === said[0].replace(/^\w+ is /, ''));
  return same ? `Input: ${listNames(args.map((a, i) => (a === 'n' ? null : params[i])).filter(Boolean))} are each ${said[0].replace(/^\w+ is /, '')}.`
    : `Input: ${listNames(said)}.`;
}

// Put a sentence right after a title's first sentence.
function afterFirst(title, text) {
  const cut = title.search(/\.\s/);
  return cut < 0 ? `${title} ${text}` : `${title.slice(0, cut + 1)} ${text}${title.slice(cut + 1)}`;
}

function withInput(item) {
  const { call, ...rest } = item;
  if (!call) return rest;
  const said = describeInput(call, item.lines);
  return said ? { ...rest, title: afterFirst(item.title, said) } : rest;
}

const asksAboutN = (q) => /\bn\b/.test(q.prompt ?? '');
const parallelPrompt = (q) => /\b(processors|cores)\b/.test(q.prompt ?? '');

function clarify(q) {
  const out = { ...q };
  if (q.context?.call) out.context = withInput(q.context);
  if (q.context?.kind === 'snippets') out.choices = q.choices.map(withInput);
  const c = out.context;
  if (c?.kind === 'code' && asksAboutN(q)) out.context = { ...c, title: defineN(c.title, c.lines) };
  if (c?.kind === 'snippets' && asksAboutN(q)) out.choices = out.choices.map((ch) => ({ ...ch, title: defineN(ch.title, ch.lines) }));
  // Memory is measured after the input is built, so the question is about extra memory.
  if (q.lens === 'memory' && q.kind === 'curve' && !/input/.test(q.prompt)) {
    out.prompt = q.prompt.replace(/how does the memory/, 'how does the extra memory').replace(/grow\?$/, 'grow, not counting its input?');
  }
  if (c?.kind === 'code' && parallelPrompt(q)) {
    const loop = q.kind === 'speedup' ? q.highlight : c.lines.findIndex((l) => /^\s+for\b/.test(l));
    const shared = sharedUpdates(c.lines, loop);
    const independent = q.kind !== 'speedup' || /do not depend on each other/.test(q.explanation);
    if (shared.length && independent) {
      if (q.kind === 'speedup') {
        out.prompt = q.prompt.replace(/ were shared across more and more processors,/, ` were shared across more and more processors, ${reductionClause(shared, 'one')},`);
        out.explanation = `${q.explanation} ${raceNote(shared)}`;
      } else {
        const clause = reductionClause(shared, 'core');
        out.prompt = /shared out evenly among cores\./.test(q.prompt)
          ? q.prompt.replace(/shared out evenly among cores\./, `shared out evenly among cores, ${clause.replace(/^each core /, 'each ')}.`)
          : `${clause.replace(/^each core keeping/, 'Each core keeps').replace(/, and each core building/, ', and each builds')}. ${q.prompt}`;
      }
    }
  }
  return out;
}

// ---------- the bank

function build() {
  const plan = rng(`${SEED}:plan`);
  const seen = new Set();
  const daily = [];
  for (let w = 0; w < WEEKS; w++) {
    // The capstone is chosen first so the weekday puzzles leave a scenario for it.
    const weekUsed = new Set();
    const capstone = dayFor(7, w, seen, rng(`${SEED}:w${w}:L7:${plan.int(0, 1e9)}`), weekUsed);
    const days = [...[1, 2, 3, 4, 5, 6].map((level) => dayFor(level, w, seen, rng(`${SEED}:w${w}:L${level}:${plan.int(0, 1e9)}`), weekUsed)), capstone];
    const monday = Fables.addDays(FIRST_MONDAY, 7 * w);
    for (const [i, day] of Fables.planWeek(days, monday).entries()) daily.push({ ...day, level: i === 6 ? 'capstone' : i + 1 });
  }
  const poolUnlimiteds = [];
  let week = WEEKS;
  for (const pool of POOLS) {
    const { days, unlimited: more } = poolPlan(pool);
    for (let w = 0; w < pool.weeks; w++) {
      for (const [i, day] of Fables.planWeek(days.slice(w * 7, w * 7 + 7), Fables.addDays(FIRST_MONDAY, 7 * (week + w))).entries()) daily.push({ ...day, level: i === 6 ? 'capstone' : i + 1 });
    }
    poolUnlimiteds.push(...more);
    week += pool.weeks;
  }
  const numberedDaily = Fables.assignSerials(daily).map((d) => {
    const id = `sf-d-${String(d.serial).padStart(4, '0')}`;
    const parts = d.parts.map((p, k) => ({ id: `${id}${'abc'[k]}`, context: d.context, maxAttempts: 2, ...p }));
    const { context, ...rest } = d;
    return { id, ...rest, parts };
  });
  const order = ['growth', 'hidden', 'redundant', 'space', 'speedup', 'workspan'];
  const unlimited = unlimitedPuzzles(seen)
    .sort((a, b) => order.indexOf(a.concept) - order.indexOf(b.concept) || a.level - b.level);
  const numberedUnlimited = Fables.assignSerials([...unlimited, ...poolUnlimiteds]).map((p) => ({ id: `sf-u-${String(p.serial).padStart(4, '0')}`, maxAttempts: 2, ...p }));
  const bank = { game: 'ScaleFables', seed: SEED, generator: 'build-bank.js v2', firstDay: FIRST_MONDAY,
    daily: numberedDaily.map((d) => ({ ...d, parts: d.parts.map(clarify) })), unlimited: numberedUnlimited.map(clarify) };
  // Puzzle versions: compared with the bank being replaced, a puzzle whose content changed goes up one.
  // Measured counts in explanations vary a little between Python versions; they are not a change.
  const content = (p) => Fables.puzzleContent(withoutMeasuredCounts(p));
  const versioned = Fables.versionPuzzles(bank, committedBank(), { content });
  Fables.assertBank(versioned);
  return versioned;
}

// Measured counts in explanations ("Measured: n = 128 took ... (×8.1 for ×8 the input)." or "... the side).")
// vary a little between Python versions and machines, so they are left out when comparing banks.
function withoutMeasuredCounts(value) {
  return JSON.parse(JSON.stringify(value, (key, v) => (key === 'explanation' && typeof v === 'string'
    ? v.replace(/Measured: [^]*?((?:input|side)\)|n = [\d,]+)\./g, 'Measured: …')
    : v)));
}

// The bank in puzzles/bank.js now, or null before the first build.
function committedBank() {
  try {
    const sandbox = {};
    new Function('window', require('node:fs').readFileSync(join(ROOT, 'puzzles', 'bank.js'), 'utf8'))(sandbox);
    return sandbox.SCALEFABLES_BANK ?? null;
  } catch {
    return null;
  }
}

module.exports = { build, measureAll, withOrder, harness, withoutMeasuredCounts, sharedUpdates, defineN, describeInput };

if (require.main === module) {
  const bank = build();
  writeFileSync(join(ROOT, 'puzzles', 'bank.js'), `// Generated by tools/build-bank.js. Do not edit by hand.\nwindow.SCALEFABLES_BANK = ${JSON.stringify(bank, null, 1)};\n`);
  const kinds = (list) => list.reduce((m, p) => ({ ...m, [p.kind]: (m[p.kind] ?? 0) + 1 }), {});
  console.log(`Wrote ${bank.daily.length} daily days (${bank.daily.reduce((s, d) => s + d.parts.length, 0)} questions ${JSON.stringify(kinds(bank.daily.flatMap((d) => d.parts)))}) and ${bank.unlimited.length} unlimited ${JSON.stringify(kinds(bank.unlimited))}.`);
}
