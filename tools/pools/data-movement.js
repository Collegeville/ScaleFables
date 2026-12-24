// Pool: data movement and bandwidth. Code that does little arithmetic for each byte it moves runs
// at the speed of memory, and more cores do not help. The bytes and arithmetic of every loop are
// counted by running it with instrumented arrays (tools/measure.py, "data"); the rest is arithmetic
// on those counts under the machine model that each puzzle states.
'use strict';

const LOOPS = [
  { key: 'sum', title: 'Adds up a list.', lines: ['def total(a, n):', '    t = 0.0', '    for i in range(n):', '        t = t + a[i]', '    return t'], arrays: 1, reads: 1, writes: 0 },
  { key: 'scale', title: 'Multiplies a list by a number.', lines: ['def scale(a, b, n, s=3.0):', '    for i in range(n):', '        b[i] = s * a[i]'], arrays: 2 },
  { key: 'add', title: 'Adds two lists.', lines: ['def add(a, b, c, n):', '    for i in range(n):', '        c[i] = a[i] + b[i]'], arrays: 3 },
  { key: 'triad', title: 'Adds a multiple of one list to another, into a third.', lines: ['def triad(a, b, c, n, s=3.0):', '    for i in range(n):', '        c[i] = a[i] + s * b[i]'], arrays: 3 },
  { key: 'dot', title: 'Multiplies two lists item by item and adds up the products.', lines: ['def dot(a, b, n):', '    t = 0.0', '    for i in range(n):', '        t = t + a[i] * b[i]', '    return t'], arrays: 2 },
  { key: 'update', title: 'Adds a multiple of one list into another.', lines: ['def update(x, y, n, s=3.0):', '    for i in range(n):', '        y[i] = y[i] + s * x[i]'], arrays: 2 },
  { key: 'cubic', title: 'Works out a cubic formula for each item.', lines: ['def cubic(a, b, n):', '    for i in range(n):', '        x = a[i]', '        b[i] = ((2.0 * x + 3.0) * x + 4.0) * x + 5.0'], arrays: 2 },
  { key: 'squares', title: 'Adds up the squares of a list.', lines: ['def squares(a, n):', '    t = 0.0', '    for i in range(n):', '        x = a[i]', '        t = t + x * x', '    return t'], arrays: 1 },
  { key: 'smooth', title: 'Averages each item with its neighbors.', lines: ['def smooth(a, b, n):', '    for i in range(1, n - 1):', '        b[i] = (a[i - 1] + a[i] + a[i + 1]) / 3.0'], arrays: 2 },
  { key: 'series', title: 'Adds up a seven-step formula of each item.', lines: ['def series(a, n):', '    t = 0.0', '    for i in range(n):', '        x = a[i]', '        t = t + (((x + 2.0) * x + 3.0) * x + 4.0) * x', '    return t'], arrays: 1 },
  { key: 'distance', title: 'Finds the squared distance of each point from the center.', lines: ['def distance(x, y, d, n):', '    for i in range(n):', '        dx = x[i] - 5.0', '        dy = y[i] - 7.0', '        d[i] = dx * dx + dy * dy'], arrays: 3 },
  { key: 'blend', title: 'Mixes two lists.', lines: ['def blend(a, b, c, n, s=0.25, t=0.75):', '    for i in range(n):', '        c[i] = s * a[i] + t * b[i]'], arrays: 3 },
  { key: 'steps', title: 'Finds the change from each item to the next.', lines: ['def steps(a, d, n):', '    for i in range(n - 1):', '        d[i] = a[i + 1] - a[i]'], arrays: 2 },
  { key: 'both', title: 'Adds two lists into the first, in place.', lines: ['def add_in(a, b, n):', '    for i in range(n):', '        a[i] = a[i] + b[i]'], arrays: 2 },
];

// Two versions with the same result, for Saturdays.
const PAIRS = [
  { key: 'fuse', title: 'Two ways to work out a[i] times 3, plus a[i] again.', moral: 'Two trips to memory cost twice as much as one, even for the same answer.',
    a: ['def two_loops(a, b, c, n):', '    for i in range(n):', '        b[i] = 3.0 * a[i]', '    for i in range(n):', '        c[i] = b[i] + a[i]'],
    b: ['def one_loop(a, b, c, n):', '    for i in range(n):', '        x = a[i]', '        c[i] = 3.0 * x + x'], arrays: 3 },
  { key: 'temp', title: 'Two ways to add up squared distances from 5.', moral: 'A temporary list is a round trip you may not need.',
    a: ['def with_list(a, t, n):', '    for i in range(n):', '        t[i] = a[i] - 5.0', '    s = 0.0', '    for i in range(n):', '        x = t[i]', '        s = s + x * x', '    return s'],
    b: ['def direct(a, t, n):', '    s = 0.0', '    for i in range(n):', '        x = a[i] - 5.0', '        s = s + x * x', '    return s'], arrays: 2 },
  { key: 'three', title: 'Two ways to add three lists.', moral: 'Finish with a number while you have it in hand.',
    a: ['def pairwise(a, b, c, d, n):', '    for i in range(n):', '        d[i] = a[i] + b[i]', '    for i in range(n):', '        d[i] = d[i] + c[i]'],
    b: ['def together(a, b, c, d, n):', '    for i in range(n):', '        d[i] = a[i] + b[i] + c[i]'], arrays: 4 },
  { key: 'reread', title: 'Two ways to cube each item.', moral: 'Read once, use many times.',
    a: ['def rereads(a, b, n):', '    for i in range(n):', '        b[i] = a[i] * a[i] * a[i]'],
    b: ['def reads_once(a, b, n):', '    for i in range(n):', '        x = a[i]', '        b[i] = x * x * x'], arrays: 2 },
];

const MORALS = {
  1: 'Count the bytes as carefully as the arithmetic.',
  2: 'A fast processor spends its life waiting if each step needs new data.',
  3: 'Cores share the road to memory.',
  4: 'The busiest-looking loop is not always the one that moves the most.',
  5: 'Past the limit, more cores only wait together.',
  7: 'Speed up what is slow: find out which it is first.',
};
const MODEL = 'Every number is 8 bytes, and every list item read or written travels to or from memory.';

const tidyNum = (x) => String(Math.round(x * 100) / 100);

// Shows where a loop's counts come from in its own code (issue #43): which list items each pass
// reads and writes, and which arithmetic it does. Read from the code shown, then checked against
// the measured counts, so the words and the measurement can't disagree.
function walkThrough(l, m) {
  const body = l.lines.slice(l.lines.findIndex((x) => /^\s+for\b/.test(x)) + 1).filter((x) => /^ {8}/.test(x));
  const items = (text) => text.match(/\w+\[[^\]]+\]/g) ?? [];
  const sides = body.map((x) => /^\s*(.+?) = (.+)$/.exec(x).slice(1));
  const writes = sides.flatMap(([left]) => items(left));
  const reads = sides.flatMap(([, right]) => items(right));
  const math = sides.map(([, right]) => right.replace(/\[[^\]]+\]/g, '')).join(' '); // not the i + 1 in a[i + 1]
  const ops = [['*', 'multiplication'], ['/', 'division'], ['+', 'addition'], ['-', 'subtraction']]
    .map(([op, name]) => [math.split(` ${op} `).length - 1, name]).filter(([count]) => count);
  const steps = ops.reduce((sum, [count]) => sum + count, 0);
  if (reads.length !== m.reads || writes.length !== m.writes || steps !== m.steps) throw new Error(`${l.key}: the code reads as ${reads.length}, ${writes.length}, ${steps}, but measured ${m.reads}, ${m.writes}, ${m.steps}`);
  const and = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
  const moved = m.reads + m.writes;
  const reused = sides.map(([left]) => left).filter((v) => /^\w+$/.test(v) && sides.some(([, right]) => right.split(new RegExp(`\\b${v}\\b`)).length > 2));
  return [
    `Each pass reads ${and(reads)}${writes.length ? ` and writes ${and(writes)}` : ''}: ${moved} list ${moved === 1 ? 'item' : 'items'} × 8 bytes = ${m.bytes} bytes.`,
    ...(reused.length ? [`${and(reused)} ${reused.length === 1 ? 'is a plain variable' : 'are plain variables'}, not ${reused.length === 1 ? 'a list item' : 'list items'}, so using ${reused.length === 1 ? 'it' : 'them'} again moves nothing more.`] : []),
    `The arithmetic is ${and(ops.map(([count, name]) => `${count} ${name}${count === 1 ? '' : 's'}`))}: ${m.steps} ${m.steps === 1 ? 'step' : 'steps'}, the same as counted by running it.`,
  ].join(' ');
}

function plan({ rng, measureAll, seed, weeks }) {
  // ---- measure every loop: bytes and arithmetic per pass
  const call = (l) => `${/def (\w+)\(/.exec(l.lines[0])[1]}(${Array.from({ length: l.arrays }, () => 'make_list(range(1, n + 3))').join(', ')}, n)`;
  const job = (key, lines, arrays) => ({ key, lines, call: call({ lines, arrays }) });
  const jobs = [...LOOPS.map((l) => job(l.key, l.lines, l.arrays)), ...PAIRS.flatMap((p) => [job(`${p.key}:a`, p.a, p.arrays), job(`${p.key}:b`, p.b, p.arrays)])];
  const counted = measureAll(jobs);
  const per = (key) => {
    const { reads, writes, steps } = counted[key];
    return { reads, writes, steps, bytes: 8 * (reads + writes), balance: (8 * (reads + writes)) / steps };
  };
  for (const p of PAIRS) {
    if (counted[`${p.key}:a`].result !== counted[`${p.key}:b`].result) throw new Error(`${p.key}: the two versions give different results`);
    if (per(`${p.key}:a`).bytes <= per(`${p.key}:b`).bytes) throw new Error(`${p.key}: version A does not move more`);
  }
  const M = Object.fromEntries(LOOPS.map((l) => [l.key, per(l.key)]));
  const said = (m) => `Counted by running it: each pass reads ${m.reads} and writes ${m.writes} list items, ${m.bytes} bytes, and does ${m.steps} arithmetic ${m.steps === 1 ? 'step' : 'steps'}.`;

  // ---- choices: the right value and three near ones, shuffled
  const pick = (r, right, others, label) => {
    const pool = [...new Set(others)].filter((v) => v > 0 && label(v) !== label(right));
    const chosen = r.shuffle([right, ...pool.sort((a, b) => Math.abs(Math.log(a / right)) - Math.abs(Math.log(b / right))).slice(0, 3)]);
    return { choices: chosen.map((v) => ({ value: v, label: label(v) })), answer: chosen.indexOf(right) };
  };
  const q = (label, kind, prompt, c, explanation) => ({ label, kind, lens: 'data', prompt, ...c, explanation });

  // A machine for a loop: what one core does, and memory speed chosen so that the loop can use
  // exactly `limit` cores.
  const machineFor = (r, m, limits) => {
    for (const limit of r.shuffle(limits)) for (const rate of r.shuffle([1, 2, 3, 4, 6])) {
      const speed = limit * m.balance * rate;
      if (Number.isInteger(Math.round(speed * 1e6) / 1e6) && speed >= 6 && speed <= 400) return { rate, speed: Math.round(speed), limit };
    }
    throw new Error('no machine fits');
  };
  const machineText = (k) => `${MODEL} One core does ${k.rate} billion arithmetic steps a second. Memory moves ${k.speed} billion bytes a second, shared by all the cores.`;
  const context = (l, note = MODEL) => ({ kind: 'code', title: l.title, lines: l.lines, note });

  const Q = {
    bytes: (l, r) => q('Data', 'number', 'How many bytes does each pass of the loop move?', pick(r, M[l.key].bytes, [8, 16, 24, 32, 40, 48], (v) => `${v} bytes`), `${said(M[l.key])}`),
    steps: (l, r) => q('Data', 'number', 'How many arithmetic steps (+, −, ×, ÷) does each pass do?', pick(r, M[l.key].steps, [1, 2, 3, 4, 5, 6, 7, 8], String), `${said(M[l.key])} Plain counting of the loop itself is left out.`),
    balance: (l, r) => {
      const m = M[l.key];
      return q('Data', 'number', 'How many bytes does it move for each arithmetic step (+, −, ×, ÷)?', pick(r, m.balance, [m.bytes, m.balance * 2, m.balance / 2, m.bytes + 8, m.balance * 1.5], (v) => `${tidyNum(v)} bytes`), `${walkThrough(l, m)} That is ${m.bytes} ÷ ${m.steps} = ${tidyNum(m.balance)} bytes for each step.`);
    },
    // One core, against memory: which takes longer per pass?
    bound: (l, r, k) => {
      const m = M[l.key];
      const compute = m.steps / k.rate;
      const move = m.bytes / k.speed;
      const options = ['The arithmetic', 'Moving the data', 'Both take the same time'];
      const answer = Math.abs(compute - move) < 1e-9 ? 2 : compute > move ? 0 : 1;
      return q('Data', 'number', 'On one core, with nothing else running, what limits how fast this loop can go?', { choices: options.map((o) => ({ label: o })), answer },
        `${said(m)} In billionths of a second, a pass needs ${m.steps} ÷ ${k.rate} = ${tidyNum(compute)} for the arithmetic and ${m.bytes} ÷ ${k.speed} = ${tidyNum(move)} for the data.${answer === 2 ? ' Neither waits for the other.' : ''}`);
    },
    cores: (l, r, k) => {
      const m = M[l.key];
      // Wrong choices on both sides, so the place of the right one gives nothing away.
      const wrong = r.shuffle([...new Set([Math.floor(k.limit / 2), k.limit * 2, k.limit - 1, k.limit * 4])].filter((v) => v > 0 && v !== k.limit)).slice(0, 2);
      const options = [k.limit, ...wrong].sort((a, b) => a - b);
      const labels = [...options.map((v) => `${v} core${v === 1 ? '' : 's'}`), 'It never stops helping'];
      return q('Data', 'number', 'The passes are shared out evenly among cores. How many cores can it use before adding more stops helping?', { choices: labels.map((label) => ({ label })), answer: options.indexOf(k.limit) },
        `${said(m)} One core uses ${k.rate} × ${tidyNum(m.balance)} = ${tidyNum(k.rate * m.balance)} billion bytes a second. Memory moves ${k.speed}, enough for ${k.speed} ÷ ${tidyNum(k.rate * m.balance)} = ${k.limit}. After that, every core waits for data.`);
    },
    speedupAt: (l, r, k, cores) => {
      const right = Math.min(cores, k.limit);
      return q('Data', 'number', `About how many times faster than one core does it run on ${cores} cores?`, (() => {
        const values = [...new Set([right, cores, Math.max(1, Math.floor(right / 2)), right * 2, 1])].slice(0, 4).sort((a, b) => a - b);
        return { choices: values.map((v) => ({ value: v, label: `${tidyNum(v)}×` })), answer: values.indexOf(right) };
      })(),
        `${cores <= k.limit ? `Memory can feed ${k.limit} cores, so all ${cores} are busy.` : `Memory can feed only ${k.limit} cores at full speed. Beyond that the data arrives no faster, so ${cores} cores run it ${k.limit}× as fast as one, not ${cores}×.`}`);
    },
    upgrade: (l, r, k, cores) => {
      const m = M[l.key];
      const time = (c, speed) => Math.max(m.steps / (k.rate * c), m.bytes / speed);
      const base = time(cores, k.speed);
      const gains = [base / time(cores * 2, k.speed), base / time(cores, k.speed * 2)];
      if (Math.abs(gains[0] - gains[1]) < 0.2) throw new Error(`${l.key}: upgrades too close`);
      const options = ['Twice as many cores', 'Memory that is twice as fast', 'Both help equally'];
      return q('Data', 'number', `It runs on ${cores} cores. Which one upgrade would make it finish soonest?`, { choices: options.map((o) => ({ label: o })), answer: gains[0] > gains[1] ? 0 : 1 },
        `Memory can feed ${k.limit} cores at full speed, and there are ${cores}. So twice the cores makes it ${tidyNum(gains[0])}× as fast, and twice the memory speed makes it ${tidyNum(gains[1])}× as fast.`);
    },
    most: (l, others, r) => {
      const set = r.shuffle([l, ...others]);
      const best = Math.max(...set.map((x) => M[x.key].balance));
      const at = set.findIndex((x) => M[x.key].balance === best);
      if (set.filter((x) => M[x.key].balance > best * 0.8).length !== 1) throw new Error('no clear winner');
      return q('Data', 'number', 'Which of these loops moves the most data for each arithmetic step?', { choices: set.map((x) => ({ label: /def (\w+)/.exec(x.lines[0])[1], lines: x.lines })), answer: at },
        `Bytes for each arithmetic step, counted by running them: ${set.map((x) => `${/def (\w+)/.exec(x.lines[0])[1]} ${tidyNum(M[x.key].balance)}`).join(', ')}.`);
    },
  };

  // ---- weeks: a different loop each day, and no loop asked the same thing twice
  const byKey = Object.fromEntries(LOOPS.map((l) => [l.key, l]));
  const WEEK_LOOPS = [
    // Mon, Tue, Wed, Thu (and two to compare it with), Fri, Sun
    ['sum', 'triad', 'scale', ['add', 'cubic', 'dot'], 'update', 'distance'],
    ['add', 'dot', 'triad', ['steps', 'squares', 'blend'], 'cubic', 'smooth'],
    ['smooth', 'blend', 'dot', ['scale', 'series', 'distance'], 'squares', 'add'],
    ['distance', 'update', 'both', ['triad', 'sum', 'squares'], 'blend', 'steps'],
  ];
  const days = [];
  for (let w = 0; w < weeks; w++) {
    const r = rng(`${seed}:data:${w}`);
    const [mon, tue, wed, thu, fri, sun] = WEEK_LOOPS[w];
    const L = byKey;
    const day = (level, ctx, parts, moral) => days.push({ level, context: ctx, parts: parts.map((p, i) => (i === parts.length - 1 ? { ...p, moral } : p)) });
    day(1, context(L[mon]), [Q.bytes(L[mon], r), Q.steps(L[mon], r)], MORALS[1]);
    {
      // Memory speed on either side of what one core needs, so the answer differs from week to week.
      const m = M[tue];
      const need = m.balance * 2;
      const k = { rate: 2, speed: Math.round(need * [0.5, 2, 1, 0.75][w]) };
      day(2, context(L[tue], machineText(k)), [Q.balance(L[tue], r), Q.bound(L[tue], r, k)], MORALS[2]);
    }
    {
      const k = machineFor(r, M[wed], [2, 3, 4, 5, 6]);
      day(3, context(L[wed], machineText(k)), [Q.bytes(L[wed], r), Q.cores(L[wed], r, k)], MORALS[3]);
    }
    {
      const [main, ...others] = thu.map((x) => L[x]);
      day(4, { kind: 'data-note', note: MODEL }, [Q.most(main, others, r), { ...Q.balance(L[thu[1]], r), context: context(L[thu[1]]) }], MORALS[4]);
    }
    {
      const k = machineFor(r, M[fri], [3, 4, 5, 6, 8]);
      const cores = w % 2 ? k.limit * 2 : k.limit * 4;
      day(5, context(L[fri], machineText(k)), [Q.cores(L[fri], r, k), Q.speedupAt(L[fri], r, k, cores)], MORALS[5]);
    }
    {
      const p = PAIRS[w];
      const [a, b] = [per(`${p.key}:a`), per(`${p.key}:b`)];
      const swap = w % 2 === 1; // the better version is not always second
      const [first, second] = swap ? [p.b, p.a] : [p.a, p.b];
      const ctx = { kind: 'code', title: p.title, lines: ['# Version A', ...first, '', '# Version B', ...second], note: `${MODEL} Memory is the limit on this machine: the arithmetic always keeps up.` };
      const ratio = a.bytes / b.bytes;
      const lines = `Counted by running both: ${swap ? `A moves ${b.bytes} bytes for each item and B moves ${a.bytes}` : `A moves ${a.bytes} bytes for each item and B moves ${b.bytes}`}, for the same result.`;
      day(6, ctx, [
        q('Data', 'number', 'Both give the same result. Which finishes sooner?', { choices: ['Version A', 'Version B', 'They take the same time'].map((label) => ({ label })), answer: swap ? 0 : 1 }, lines),
        q('Data', 'number', 'How many times as many bytes does the slower version move?', pick(r, ratio, [1.25, 1.5, 2, 2.5, 3, 4, ratio * 2], (v) => `${tidyNum(v)}×`), lines),
      ], p.moral);
    }
    {
      const k = machineFor(r, M[sun], [4, 5, 6, 8]);
      const cores = w % 2 ? Math.floor(k.limit / 2) : k.limit * 2;
      day(7, context(L[sun], machineText(k)), [Q.balance(L[sun], r), Q.cores(L[sun], r, k), Q.upgrade(L[sun], r, k, cores)], MORALS[7]);
    }
  }

  // ---- unlimited: the questions the weeks did not ask
  const unlimited = [];
  const u = rng(`${seed}:data:u`);
  const askedBytes = new Set(WEEK_LOOPS.flatMap((x) => [x[0], x[2]]));
  const askedBalance = new Set(WEEK_LOOPS.flatMap((x) => [x[1], x[3][1], x[5]]));
  const askedCores = new Set(WEEK_LOOPS.flatMap((x) => [x[2], x[4], x[5]]));
  for (const l of LOOPS) {
    if (!askedBytes.has(l.key)) unlimited.push({ level: 1, context: context(l), question: Q.bytes(l, u), moral: MORALS[1] });
    if (!askedBalance.has(l.key)) unlimited.push({ level: 2, context: context(l), question: Q.balance(l, u), moral: MORALS[2] });
    if (!askedCores.has(l.key)) {
      const k = machineFor(u, M[l.key], [2, 3, 4, 5, 6, 7, 8]);
      unlimited.push({ level: 3, context: context(l, machineText(k)), question: Q.cores(l, u, k), moral: MORALS[3] });
    }
  }
  return { days, unlimited };
}

module.exports = { key: 'data-movement', concept: 'data', weeks: 4, plan };
