// Pool: all three lenses on one piece of code. How the arithmetic, the memory it holds and the data
// it moves each grow, and which grows fastest. All three are measured by running the code.
'use strict';

const RANK = ['1', 'log n', 'n', 'n log n', 'n^2', 'n^3'];
const LABEL = { 1: 'O(1)', 'log n': 'O(log n)', n: 'O(n)', 'n log n': 'O(n log n)', 'n^2': 'O(n²)', 'n^3': 'O(n³)' };

// blank(k) makes a list of k zeros; players see it as [0.0] * (k).
const S = [
  { key: 'one-pass', title: 'Adds up a list.', lines: ['def add_up(a, n):', '    t = 0.0', '    for i in range(n):', '        t = t + a[i]', '    return t'], compute: 'n', memory: '1', data: 'n', moral: 'One pass, one answer: the three lenses can agree.',
    why: { compute: 'One step for each item.', memory: 'One running total.', data: 'Each item is read once.' } },
  { key: 'find', title: 'Finds a value in a sorted list.', lines: ['def find(a, n, want=0.5):', '    lo = 0', '    hi = n', '    while hi - lo > 1:', '        mid = (lo + hi) // 2', '        if a[mid] > want:', '            hi = mid', '        else:', '            lo = mid', '    return lo'], compute: 'log n', memory: '1', data: 'log n', moral: 'Data you never touch costs nothing to move.',
    why: { compute: 'Each step halves what is left.', memory: 'A few numbers, whatever n is.', data: 'It reads one item each time it halves the list, and never the rest.' } },
  { key: 'polish', title: 'Works on each item for n steps.', lines: ['def polish(a, n):', '    t = 0.0', '    for i in range(n):', '        x = a[i]', '        y = 1.0', '        for k in range(n):', '            y = y * 0.5 + 0.25', '        t = t + x * y', '    return t'], compute: 'n^2', memory: '1', data: 'n', moral: 'Plenty of arithmetic on little data is work that cores love.',
    why: { compute: 'n steps for each of n items.', memory: 'Three numbers, whatever n is.', data: 'Each item is read once, then worked on without going back to memory.' } },
  { key: 'pairs', title: 'Adds up the products of all pairs.', lines: ['def all_products(a, n):', '    t = 0.0', '    for i in range(n):', '        for j in range(n):', '            t = t + a[i] * a[j]', '    return t'], compute: 'n^2', memory: '1', data: 'n^2', moral: 'Holding little is not the same as moving little.',
    why: { compute: 'n steps for each of n items.', memory: 'One running total.', data: 'Every one of the n × n steps reads from the list again.' } },
  { key: 'flip', title: 'Makes a reversed copy of a list.', lines: ['def flipped(a, n):', '    out = blank(n)', '    for i in range(n):', '        out[i] = a[n - 1 - i]', '    return out'], compute: 'n', memory: 'n', data: 'n', moral: 'A copy costs time, space and traffic.',
    why: { compute: 'One step for each item.', memory: 'A second list of n items.', data: 'One read and one write for each item.' } },
  { key: 'table', title: 'Makes an n by n multiplication table.', lines: ['def times_table(a, n):', '    out = blank(n * n)', '    for i in range(n):', '        for j in range(n):', '            out[i * n + j] = float(i * j)', '    return out'], compute: 'n^2', memory: 'n^2', data: 'n^2', moral: 'A table of every pair is n squared three times over.',
    why: { compute: 'n steps for each of n rows.', memory: 'n × n numbers are kept.', data: 'Every entry is written.' } },
  { key: 'iterate', title: 'Repeats a formula n times on one number.', lines: ['def settle(a, n):', '    x = a[0]', '    for i in range(n):', '        x = x * 0.5 + 1.0', '    return x'], compute: 'n', memory: '1', data: '1', moral: 'A loop can be long and never touch memory.',
    why: { compute: 'One step for each repeat.', memory: 'One number.', data: 'One item is read at the start; after that nothing moves.' } },
  { key: 'row-sums', title: 'Adds up each row of an n by n table.', square: true, lines: ['def row_sums(a, n):', '    out = blank(n)', '    for i in range(n):', '        t = 0.0', '        for j in range(n):', '            t = t + a[i * n + j]', '        out[i] = t', '    return out'], compute: 'n^2', memory: 'n', data: 'n^2', moral: 'A small answer can take a lot of reading.',
    why: { compute: 'n steps for each of n rows.', memory: 'One sum for each of the n rows.', data: 'All n × n entries are read.' } },
  { key: 'ends', title: 'Adds the first item to the last.', lines: ['def ends(a, n):', '    return a[0] + a[n - 1]'], compute: '1', memory: '1', data: '1', moral: 'Some questions are the same size whatever the data.',
    why: { compute: 'One step, whatever n is.', memory: 'Nothing is kept.', data: 'Two reads, whatever n is.' } },
  { key: 'deep', title: 'Works on each item for n times n steps.', lines: ['def deep(a, n):', '    t = 0.0', '    for i in range(n):', '        x = a[i]', '        for j in range(n):', '            for k in range(n):', '                x = x * 0.5 + 1.0', '        t = t + x', '    return t'], compute: 'n^3', memory: '1', data: 'n', moral: 'When arithmetic outgrows data, faster cores are the answer.',
    why: { compute: 'n × n steps for each of n items.', memory: 'Two numbers, whatever n is.', data: 'Each item is read once.' } },
  { key: 'passes', title: 'Goes through the list again each time its step doubles.', lines: ['def passes(a, n):', '    t = 0.0', '    step = 1', '    while step < n:', '        for i in range(n):', '            t = t + a[i]', '        step = step * 2', '    return t'], compute: 'n log n', memory: '1', data: 'n log n', moral: 'Every extra pass is another trip to memory.',
    why: { compute: 'About log n passes of n steps.', memory: 'Two numbers, whatever n is.', data: 'Each pass reads the whole list again.' } },
  { key: 'restart', title: 'Works out running totals, starting over for each.', lines: ['def totals(a, n):', '    out = blank(n)', '    for i in range(n):', '        t = 0.0', '        for j in range(i + 1):', '            t = t + a[j]', '        out[i] = t', '    return out'], compute: 'n^2', memory: 'n', data: 'n^2', moral: 'Starting over moves the same data again and again.',
    why: { compute: 'On average n ÷ 2 steps for each of n totals.', memory: 'One total for each item.', data: 'Early items are read again for every later total.' } },
];

function plan({ rng, raw, harness, seed, weeks }) {
  const shown = (s) => s.lines.map((l) => l.replace(/blank\((.+)\)$/, (_, k) => `[0.0] * ${/^\w+$/.test(k) ? k : `(${k})`}`));
  const call = (s) => `${/def (\w+)\(/.exec(s.lines[0])[1]}(make_list(range(${s.square ? 'n * n' : 'n'})), n)`;
  const small = { 'n^3': [8, 16, 24, 32, 48], 'n^2': [32, 64, 128, 256] };
  const sizes = (s, cls) => small[cls] ?? [64, 128, 256, 512, 1024];
  // Memory is measured large where the code allows it, so growth shows over the fixed overhead.
  const memSizes = (s) => (s.compute === 'n^3' ? small['n^3'] : s.compute === 'n^2' ? (s.memory === 'n' ? [256, 512, 1024, 2048] : [32, 64, 128, 256]) : [1000, 2000, 4000, 8000, 16000]);
  const jobs = S.flatMap((s) => {
    const code = harness(s.lines, call(s));
    const run = s.compute === 'n^3' ? small['n^3'] : sizes(s, s.compute);
    return [
      { key: `${s.key}:ops`, code, sizes: run, measure: 'ops' },
      { key: `${s.key}:mem`, code, sizes: memSizes(s), measure: 'mem' },
      { key: `${s.key}:data`, code, sizes: run, measure: 'traffic' },
    ];
  });
  const res = raw(jobs);
  const at = {};
  for (const s of S) {
    const got = { compute: res[`${s.key}:ops`], memory: res[`${s.key}:mem`], data: res[`${s.key}:data`] };
    for (const lens of ['compute', 'memory', 'data']) if (got[lens].class !== s[lens]) throw new Error(`${s.key}: ${lens} measured ${got[lens].class}, claimed ${s[lens]}`);
    at[s.key] = { got, sizes: { compute: jobs.find((j) => j.key === `${s.key}:ops`).sizes, memory: memSizes(s), data: jobs.find((j) => j.key === `${s.key}:data`).sizes } };
  }

  const fmt = (x) => x.toLocaleString('en-US');
  const evidence = (s, lens, unit) => {
    const { got, sizes: z } = at[s.key];
    const v = got[lens].values;
    const ratio = v.at(-1) / v[0];
    if (s[lens] === '1') return `Measured: ${unit === 'bytes' ? 'never more than 2 KB extra' : `${fmt(v[0])} ${unit}`}, from n = ${fmt(z[lens][0])} to n = ${fmt(z[lens].at(-1))}.`;
    return `Measured: n = ${fmt(z[lens][0])} took ${fmt(v[0])} ${unit}, n = ${fmt(z[lens].at(-1))} took ${fmt(v.at(-1))} (×${ratio >= 10 ? fmt(Math.round(ratio)) : ratio.toFixed(1)} for ×${fmt(z[lens].at(-1) / z[lens][0])} the input).`;
  };
  const choices = (r, right) => {
    const others = RANK.filter((c) => c !== right).sort((a, b) => Math.abs(RANK.indexOf(a) - RANK.indexOf(right)) - Math.abs(RANK.indexOf(b) - RANK.indexOf(right))).slice(0, 3);
    const picks = r.shuffle([right, ...others]);
    return { choices: picks.map((c) => ({ cls: c, label: LABEL[c] })), answer: picks.indexOf(right) };
  };
  const Q = {
    compute: (s, r) => ({ label: 'Big-O', kind: 'curve', lens: 'compute', prompt: 'As n grows, how does the number of steps grow?', ...choices(r, s.compute), explanation: `${s.why.compute} That is ${LABEL[s.compute]}. ${evidence(s, 'compute', 'steps')}` }),
    memory: (s, r) => ({ label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'As n grows, how does the extra memory it holds grow?', ...choices(r, s.memory), explanation: `${s.why.memory} That is ${LABEL[s.memory]}. ${evidence(s, 'memory', 'bytes')}` }),
    data: (s, r) => ({ label: 'Data', kind: 'curve', lens: 'data', prompt: 'As n grows, how does the number of list items it reads and writes grow?', ...choices(r, s.data), explanation: `${s.why.data} That is ${LABEL[s.data]}. ${evidence(s, 'data', 'reads and writes')}` }),
    gap: (s) => {
      const a = RANK.indexOf(s.compute);
      const d = RANK.indexOf(s.data);
      const options = ['The arithmetic', 'The data it moves', 'Both grow at the same rate'];
      return { label: 'Lenses', kind: 'number', lens: 'data', prompt: 'For a very large n, which grows faster: the arithmetic, or the data it moves?', choices: options.map((label) => ({ label })), answer: a > d ? 0 : d > a ? 1 : 2,
        explanation: `The steps grow as ${LABEL[s.compute]} and the reads and writes as ${LABEL[s.data]}. ${a > d ? 'It works longer and longer on each item it fetches, so fast cores pay off.' : 'Each step keeps needing about as much data, so memory speed matters as much as the cores.'} ${s.why.data}` };
    },
  };
  // Two weeks. Weekdays pair two lenses; Sunday asks all three.
  const by = Object.fromEntries(S.map((s) => [s.key, s]));
  const WEEKS = [
    [['one-pass', 'compute', 'data'], ['flip', 'compute', 'memory'], ['polish', 'data', 'gap'], ['row-sums', 'memory', 'data'], ['passes', 'compute', 'data'], ['deep', 'compute', 'gap'], ['pairs', 'compute', 'memory', 'data']],
    [['iterate', 'compute', 'data'], ['ends', 'compute', 'data'], ['find', 'compute', 'data'], ['row-sums', 'compute', 'gap'], ['deep', 'memory', 'data'], ['table', 'compute', 'gap'], ['restart', 'compute', 'memory', 'data']],
  ];
  const days = WEEKS.slice(0, weeks).flatMap((week, w) => week.map(([key, ...asks], i) => {
    const s = by[key];
    const r = rng(`${seed}:${w}:${i}`);
    const parts = asks.map((k) => Q[k](s, r));
    parts[parts.length - 1].moral = s.moral;
    return { level: i + 1, context: { kind: 'code', title: s.title, lines: shown(s), call: call(s) }, parts };
  }));
  const asked = new Set(WEEKS.flatMap((week) => week.flatMap(([key, ...asks]) => asks.map((k) => `${key}|${k}`))));
  const r = rng(`${seed}:u`);
  const unlimited = S.flatMap((s) => ['compute', 'memory', 'data', 'gap'].filter((k) => !asked.has(`${s.key}|${k}`)).map((k, i) => ({ level: k === 'gap' ? 3 : k === 'data' ? 2 : 1, context: { kind: 'code', title: s.title, lines: shown(s), call: call(s) }, question: Q[k](s, r), moral: s.moral })));
  return { days, unlimited };
}

module.exports = { key: 'lenses', concept: 'lenses', weeks: 2, plan };
