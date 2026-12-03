// Pool: grids. Code that works on an n by n grid, where n is the side, not the number of cells.
// How do its steps and its memory grow with the side, how many times the steps when the side
// doubles, and which grows faster? Every answer is measured by running the code (tools/measure.py).
'use strict';

const RANK = ['1', 'log n', 'n', 'n log n', 'n^2', 'n^3'];
const LABEL = { 1: 'O(1)', 'log n': 'O(log n)', n: 'O(n)', 'n log n': 'O(n log n)', 'n^2': 'O(n²)', 'n^3': 'O(n³)' };
const POWER = { 1: 0, n: 1, 'n^2': 2, 'n^3': 3 };

// Each scenario: f(a, n), where a holds the n × n cells row by row (cell (i, j) is a[i * n + j]);
// blank(k) makes a list of k zeros, shown to players as [0.0] * (k).
const S = [
  { key: 'corner', title: 'Adds up the four corner cells.',
    lines: ['def corners(a, n):', '    return a[0] + a[n - 1] + a[n * n - n] + a[n * n - 1]'],
    steps: '1', memory: '1', why: { steps: 'Four cells, whatever the size of the grid.', memory: 'Nothing is kept.' },
    moral: 'A big grid does not make every question big.' },
  { key: 'one-row', title: 'Adds up the top row.',
    lines: ['def top_row(a, n):', '    t = 0.0', '    for j in range(n):', '        t = t + a[j]', '    return t'],
    steps: 'n', memory: '1', why: { steps: 'One step for each of the n cells in a row.', memory: 'One running total.' },
    moral: 'One row of an n by n grid is only n cells.' },
  { key: 'diagonal', title: 'Adds up the cells on the diagonal, from top left to bottom right.',
    lines: ['def diagonal(a, n):', '    t = 0.0', '    for i in range(n):', '        t = t + a[i * n + i]', '    return t'],
    steps: 'n', memory: '1', why: { steps: 'The diagonal has n cells.', memory: 'One running total.' },
    moral: 'A line through a grid grows with its side, not its area.' },
  { key: 'border', title: 'Adds up the cells on the four edges (corners count twice).',
    lines: ['def border(a, n):', '    t = 0.0', '    for i in range(n):', '        t = t + a[i] + a[(n - 1) * n + i] + a[i * n] + a[i * n + n - 1]', '    return t'],
    steps: 'n', memory: '1', why: { steps: 'Four cells for each i: about 4n, which grows as n.', memory: 'One running total.' },
    moral: 'The edge of a grid grows like its side.' },
  { key: 'column-copy', title: 'Copies the first column into a new list.',
    lines: ['def first_column(a, n):', '    out = blank(n)', '    for i in range(n):', '        out[i] = a[i * n]', '    return out'],
    steps: 'n', memory: 'n', why: { steps: 'One step for each row.', memory: 'A new list of n cells.' },
    moral: 'Jumping down a column still touches only n cells.' },
  { key: 'total', title: 'Adds up every cell.',
    lines: ['def total(a, n):', '    t = 0.0', '    for i in range(n):', '        for j in range(n):', '            t = t + a[i * n + j]', '    return t'],
    steps: 'n^2', memory: '1', why: { steps: 'n × n cells, one step each.', memory: 'One running total.' },
    moral: 'Linear in the cells is quadratic in the side.' },
  { key: 'upper', title: 'Adds up the cells on and above the diagonal.',
    lines: ['def upper(a, n):', '    t = 0.0', '    for i in range(n):', '        for j in range(i, n):', '            t = t + a[i * n + j]', '    return t'],
    steps: 'n^2', memory: '1', why: { steps: 'n, then n − 1, then n − 2 cells, down to 1: about n² ÷ 2, which still grows as n².', memory: 'One running total.' },
    moral: 'Half a grid is still a grid.' },
  { key: 'col-max', title: 'Finds the largest cell in each column.',
    lines: ['def column_max(a, n):', '    out = blank(n)', '    for j in range(n):', '        m = a[j]', '        for i in range(n):', '            if a[i * n + j] > m:', '                m = a[i * n + j]', '        out[j] = m', '    return out'],
    steps: 'n^2', memory: 'n', why: { steps: 'n cells in each of n columns.', memory: 'One answer for each of the n columns.' },
    moral: 'A small answer can take a whole grid of reading.' },
  { key: 'transpose', title: 'Makes a copy of the grid flipped across its diagonal.',
    lines: ['def flipped(a, n):', '    out = blank(n * n)', '    for i in range(n):', '        for j in range(n):', '            out[j * n + i] = a[i * n + j]', '    return out'],
    steps: 'n^2', memory: 'n^2', why: { steps: 'One step for each of the n × n cells.', memory: 'A second grid of n × n cells.' },
    moral: 'A copy of a grid costs a grid.' },
  { key: 'smooth', title: 'Makes a new grid where each inside cell is the average of its four neighbors.',
    lines: ['def smooth(a, n):', '    out = blank(n * n)', '    for i in range(1, n - 1):', '        for j in range(1, n - 1):', '            c = i * n + j', '            out[c] = (a[c - 1] + a[c + 1] + a[c - n] + a[c + n]) / 4', '    return out'],
    steps: 'n^2', memory: 'n^2', why: { steps: 'A fixed amount of work for each of about n × n cells.', memory: 'A new grid of n × n cells.' },
    moral: 'Four neighbors is a constant; the grid is what grows.' },
  { key: 'window', title: 'Adds up the 3 by 3 block around every inside cell.',
    lines: ['def blocks(a, n):', '    t = 0.0', '    for i in range(1, n - 1):', '        for j in range(1, n - 1):', '            for di in (-1, 0, 1):', '                for dj in (-1, 0, 1):', '                    t = t + a[(i + di) * n + j + dj]', '    return t'],
    steps: 'n^2', memory: '1', why: { steps: 'Four loops, but two of them always run three times: 9 steps for each of about n × n cells.', memory: 'One running total.' },
    moral: 'Count only the loops that grow.' },
  { key: 'mat-vec', title: 'Multiplies the grid by its own top row, as a matrix times a vector.',
    lines: ['def times_row(a, n):', '    out = blank(n)', '    for i in range(n):', '        t = 0.0', '        for j in range(n):', '            t = t + a[i * n + j] * a[j]', '        out[i] = t', '    return out'],
    steps: 'n^2', memory: 'n', why: { steps: 'n products for each of n rows.', memory: 'One answer for each row.' },
    moral: 'A matrix times a vector reads the whole matrix once.' },
  { key: 'row-pairs', title: 'Adds up, for every pair of rows, the products of their matching cells.',
    lines: ['def row_pairs(a, n):', '    t = 0.0', '    for i in range(n):', '        for k in range(i + 1, n):', '            for j in range(n):', '                t = t + a[i * n + j] * a[k * n + j]', '    return t'],
    steps: 'n^3', memory: '1', why: { steps: 'About n² ÷ 2 pairs of rows, n products each.', memory: 'One running total.' },
    moral: 'Pairs of rows are pairs times a row.' },
  { key: 'matmul', title: 'Multiplies the grid by itself, as a matrix.',
    lines: ['def squared(a, n):', '    out = blank(n * n)', '    for i in range(n):', '        for j in range(n):', '            t = 0.0', '            for k in range(n):', '                t = t + a[i * n + k] * a[k * n + j]', '            out[i * n + j] = t', '    return out'],
    steps: 'n^3', memory: 'n^2', why: { steps: 'n products for each of the n × n cells of the answer.', memory: 'An answer grid of n × n cells.' },
    moral: 'Each answer cell reads a whole row and a whole column.' },
  { key: 'row-search', title: 'Finds where a value sits in each row, by halving. Each row is in order.',
    lines: ['def find_in_rows(a, n):', '    t = 0', '    for i in range(n):', '        want = i * n + n // 3', '        lo, hi = 0, n', '        while hi - lo > 1:', '            mid = (lo + hi) // 2', '            if a[i * n + mid] > want:', '                hi = mid', '            else:', '                lo = mid', '        t = t + lo', '    return t'],
    steps: 'n log n', memory: '1', why: { steps: 'n rows, each searched in about log n halvings.', memory: 'A few numbers.' },
    moral: 'Order inside each row saves reading the whole grid.' },
  { key: 'staircase', title: 'Finds the cell holding n × n ÷ 2, in a grid whose rows and columns are both in order.',
    lines: ['def staircase(a, n):', '    want = n * n // 2', '    row, col = 0, n - 1', '    while row < n and col >= 0:', '        v = a[row * n + col]', '        if v == want:', '            return row, col', '        if v > want:', '            col = col - 1', '        else:', '            row = row + 1', '    return None'],
    steps: 'n', memory: '1', why: { steps: 'Each step moves down a row or left a column, so it takes fewer than 2n steps.', memory: 'Three numbers.' },
    moral: 'With two orders to lean on, a search walks one path, not the whole grid.' },
  { key: 'shrink', title: 'Halves the grid’s side by averaging each 2 by 2 block, again and again, until one cell is left.',
    lines: ['def shrink(a, n):', '    g = a', '    k = n', '    while k > 1:', '        h = k // 2', '        out = blank(h * h)', '        for i in range(h):', '            for j in range(h):', '                c = 2 * i * k + 2 * j', '                out[i * h + j] = (g[c] + g[c + 1] + g[c + k] + g[c + k + 1]) / 4', '        g = out', '        k = h', '    return g[0]'],
    steps: 'n^2', memory: 'n^2', why: { steps: 'n² ÷ 4 blocks, then n² ÷ 16, and so on: the rounds add up to less than n² ÷ 3, so the first round sets the pace.', memory: 'The first smaller grid holds n² ÷ 4 cells.' },
    moral: 'Shrinking rounds add up to less than the first one doubled.' },
  { key: 'restart-rows', title: 'Works out, for every cell, the total of its row up to that cell, starting over each time.',
    lines: ['def row_totals(a, n):', '    t = 0.0', '    for i in range(n):', '        for j in range(n):', '            for k in range(j + 1):', '                t = t + a[i * n + k]', '    return t'],
    steps: 'n^3', memory: '1', why: { steps: 'About n ÷ 2 steps for each of the n × n cells.', memory: 'One running total.' },
    moral: 'Starting over for every cell turns a grid into a cube.' },
  { key: 'row-slices', title: 'Adds up every cell, one row slice at a time.',
    lines: ['def by_rows(a, n):', '    t = 0.0', '    for i in range(n):', '        row = a[i * n:(i + 1) * n]', '        t = t + sum(row)', '    return t'],
    steps: 'n^2', memory: 'n', why: { steps: 'Each slice copies n cells and sum reads them again, for each of n rows.', memory: 'A copy of one row at a time.' },
    moral: 'A slice is a copy: it costs steps and memory.' },
  { key: 'summed', title: 'Makes a table where each cell holds the total of every cell above and to the left of it, itself included.',
    lines: ['def area_totals(a, n):', '    out = blank(n * n)', '    for i in range(n):', '        for j in range(n):', '            c = i * n + j', '            s = a[c]', '            if i > 0:', '                s = s + out[c - n]', '            if j > 0:', '                s = s + out[c - 1]', '            if i > 0 and j > 0:', '                s = s - out[c - n - 1]', '            out[c] = s', '    return out'],
    steps: 'n^2', memory: 'n^2', why: { steps: 'Each total reuses three earlier ones: a fixed amount of work for each of n × n cells.', memory: 'A table of n × n totals.' },
    moral: 'Reuse the totals you already have.' },
];

function plan({ rng, raw, harness, seed, weeks }) {
  const shown = (s) => s.lines.map((l) => l.replace(/blank\((.+)\)$/, (_, k) => `[0.0] * ${/^\w+$/.test(k) ? k : `(${k})`}`));
  const call = (s) => `${/def (\w+)\(/.exec(s.lines[0])[1]}(make_list(range(n * n)), n)`;
  const opSizes = (cls) => (cls === 'n^3' ? [8, 16, 24, 32, 48] : cls === 'n^2' ? [32, 64, 128, 256] : [64, 128, 256, 512, 1024]);
  const memSizes = (s) => (s.steps === 'n^3' ? [32, 64, 96, 128] : [128, 256, 512, 1024]);
  const jobs = S.flatMap((s) => {
    const code = harness(s.lines, call(s));
    return [
      { key: `${s.key}:ops`, code, sizes: opSizes(s.steps), measure: 'ops' },
      { key: `${s.key}:mem`, code, sizes: memSizes(s), measure: 'mem' },
    ];
  });
  const res = raw(jobs);
  const sizesOf = Object.fromEntries(jobs.map((j) => [j.key, j.sizes]));
  const wrong = S.flatMap((s) => {
    const steps = res[`${s.key}:ops`].class;
    const mem = res[`${s.key}:mem`].class;
    return [...(steps !== s.steps ? [`${s.key}: steps measured ${steps}, claimed ${s.steps}`] : []), ...(mem !== s.memory ? [`${s.key}: memory measured ${mem}, claimed ${s.memory}`] : [])];
  });
  if (wrong.length) throw new Error(wrong.join('; '));

  const fmt = (x) => x.toLocaleString('en-US');
  const evidence = (s, what) => {
    const key = `${s.key}:${what}`;
    const vals = res[key].values;
    const z = sizesOf[key];
    if (what === 'mem' && s.memory === '1') return `Measured: never more than 2 KB extra, from n = ${fmt(z[0])} to n = ${fmt(z.at(-1))}.`;
    const unit = what === 'mem' ? 'bytes' : 'steps';
    const ratio = vals.at(-1) / vals[0];
    return `Measured: n = ${fmt(z[0])} took ${fmt(vals[0])} ${unit}, n = ${fmt(z.at(-1))} took ${fmt(vals.at(-1))} (×${ratio >= 10 ? fmt(Math.round(ratio)) : ratio.toFixed(1)} for ×${fmt(z.at(-1) / z[0])} the side).`;
  };
  const curve = (r, right) => {
    const others = RANK.filter((c) => c !== right).sort((x, y) => Math.abs(RANK.indexOf(x) - RANK.indexOf(right)) - Math.abs(RANK.indexOf(y) - RANK.indexOf(right))).slice(0, 3);
    const picks = r.shuffle([right, ...others]);
    return { choices: picks.map((c) => ({ cls: c, label: LABEL[c] })), answer: picks.indexOf(right) };
  };
  // The largest measured pair of sizes where the side doubles, and the steps there.
  const doubling = (s) => {
    const key = `${s.key}:ops`;
    const z = sizesOf[key];
    const v = res[key].values;
    for (let j = z.length - 1; j > 0; j--) {
      const i = z.indexOf(z[j] / 2);
      if (i >= 0) return { from: z[i], to: z[j], a: v[i], b: v[j] };
    }
    throw new Error(`${s.key}: no doubled size`);
  };
  const TIMES = ['×1 (about the same)', '×2', '×4', '×8'];
  const Q = {
    steps: (s, r) => ({ label: 'Big-O', kind: 'curve', lens: 'compute', prompt: 'n is the side of the grid. As n grows, how do the steps grow?', ...curve(r, s.steps), explanation: `${s.why.steps} That is ${LABEL[s.steps]}. ${evidence(s, 'ops')}` }),
    memory: (s, r) => ({ label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'n is the side of the grid. As n grows, how does the extra memory it holds grow?', ...curve(r, s.memory), explanation: `${s.why.memory} That is ${LABEL[s.memory]}. ${evidence(s, 'mem')}` }),
    double: (s) => {
      const k = POWER[s.steps];
      const d = doubling(s);
      const got = Math.log2(d.b / d.a);
      if (Math.abs(got - k) > 0.3) throw new Error(`${s.key}: doubling the side measured ×${(d.b / d.a).toFixed(2)}, claimed ×${2 ** k}`);
      return { label: 'Double', kind: 'number', lens: 'compute', prompt: 'If the side of the grid doubles, about how many times as many steps does it take?', choices: TIMES.map((label) => ({ label })), answer: k,
        explanation: `The steps grow as ${LABEL[s.steps]}, so twice the side gives ${k === 0 ? 'about the same number of steps' : `2${k > 1 ? `${k === 2 ? '²' : '³'} = ${2 ** k}` : ''} times as many`}. ${s.why.steps} Measured: n = ${fmt(d.from)} took ${fmt(d.a)} steps, n = ${fmt(d.to)} took ${fmt(d.b)} (×${(d.b / d.a).toFixed(1)}).` };
    },
    faster: (s) => {
      const d = RANK.indexOf(s.steps) - RANK.indexOf(s.memory);
      const options = ['The steps', 'The memory', 'Both grow at the same rate'];
      const answer = d > 0 ? 0 : d < 0 ? 1 : 2;
      return { label: 'Versus', kind: 'number', lens: 'memory', prompt: 'For a very large grid, which grows faster: the steps, or the extra memory it holds?', choices: options.map((label) => ({ label })), answer,
        explanation: `The steps grow as ${LABEL[s.steps]} and the memory as ${LABEL[s.memory]}${answer === 2 ? ', the same rate.' : '.'} ${s.why.steps} ${s.why.memory}` };
    },
  };

  const by = Object.fromEntries(S.map((s) => [s.key, s]));
  // Four weeks. Each weekday asks two questions about one piece of code, the capstone three;
  // the week climbs from a single row to whole-grid and grid-times-grid work.
  const WEEKS = [
    [['one-row', 'steps', 'double'], ['total', 'steps', 'memory'], ['column-copy', 'memory', 'faster'], ['upper', 'steps', 'double'], ['transpose', 'memory', 'faster'], ['row-search', 'steps', 'memory'], ['matmul', 'steps', 'memory', 'double']],
    [['corner', 'steps', 'double'], ['border', 'steps', 'memory'], ['col-max', 'steps', 'memory'], ['window', 'steps', 'double'], ['mat-vec', 'memory', 'faster'], ['shrink', 'steps', 'double'], ['restart-rows', 'steps', 'double', 'faster']],
    [['diagonal', 'steps', 'memory'], ['corner', 'memory', 'faster'], ['row-slices', 'steps', 'memory'], ['total', 'double', 'faster'], ['smooth', 'steps', 'faster'], ['staircase', 'steps', 'double'], ['row-pairs', 'steps', 'memory', 'double']],
    [['column-copy', 'steps', 'double'], ['transpose', 'steps', 'double'], ['upper', 'memory', 'faster'], ['mat-vec', 'steps', 'double'], ['row-slices', 'double', 'faster'], ['shrink', 'memory', 'faster'], ['summed', 'steps', 'memory', 'double']],
  ];
  const context = (s) => ({ kind: 'code', title: `${s.title} The grid is n by n, stored row by row in a, so cell (i, j) is a[i * n + j].`, lines: shown(s), call: call(s) });
  const days = WEEKS.slice(0, weeks).flatMap((week, w) => week.map(([key, ...asks], i) => {
    const s = by[key];
    const r = rng(`${seed}:${w}:${i}`);
    const parts = asks.map((k) => Q[k](s, r));
    parts[parts.length - 1].moral = s.moral;
    return { level: i + 1, context: context(s), parts };
  }));
  const asked = new Set(WEEKS.flatMap((week) => week.flatMap(([key, ...asks]) => asks.map((k) => `${key}|${k}`))));
  if (asked.size !== WEEKS.flat().reduce((t, d) => t + d.length - 1, 0)) throw new Error('grids: a question is asked twice');
  const r = rng(`${seed}:u`);
  const LEVEL = { steps: 1, double: 2, memory: 2, faster: 3 };
  const unlimited = S.flatMap((s) => Object.keys(Q).filter((k) => !asked.has(`${s.key}|${k}`)).filter((k) => k !== 'double' || s.steps in POWER)
    .map((k) => ({ level: LEVEL[k], context: context(s), question: Q[k](s, r), moral: s.moral })));
  return { days, unlimited };
}

module.exports = { key: 'grids', concept: 'grids', weeks: 4, plan };
