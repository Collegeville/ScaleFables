// Pool: searching and sorting, at CS1 level (added 2026-12-08, from the Course Fables CS1 dry run).
// Two kinds of day:
//   Two ways: two versions of a sorting or searching job give the same answer; how do their steps
//     grow, which wins for large n or at n = 4, and what memory does each hold? Measured by running
//     both (tools/measure.py), which also counts every comparison Python's own sort makes.
//   Trace: a classic algorithm run by hand on a short list. What is the list after one pass? How
//     many times does the loop run? Every answer, right and wrong, comes from running the code
//     shown (the "result" measure), stopped after the asked-for number of passes.
'use strict';

const RANK = ['1', 'log n', 'n', 'n log n', 'n^2', 'n^3'];
const LABEL = { 1: 'O(1)', 'log n': 'O(log n)', n: 'O(n)', 'n log n': 'O(n log n)', 'n^2': 'O(n²)', 'n^3': 'O(n³)' };
const SMALL_N = 4;
const SCRAMBLED = (name) => `${name}(make_list(scrambled(n)), n)`;
const IN_ORDER = (name) => `${name}(make_list(range(n)), n)`;

const SELECTION = (name) => [`def ${name}(a, n):`, '    for i in range(n - 1):', '        smallest = i', '        for j in range(i + 1, n):', '            if a[j] < a[smallest]:', '                smallest = j', '        a[i], a[smallest] = a[smallest], a[i]', '    return a'];
const INSERTION = (name) => [`def ${name}(a, n):`, '    for i in range(1, n):', '        x = a[i]', '        j = i - 1', '        while j >= 0 and a[j] > x:', '            a[j + 1] = a[j]', '            j -= 1', '        a[j + 1] = x', '    return a'];

// Each pair: a job, version A and version B (each f(a, n)), the input, the growth class of each
// one's steps and memory (checked against the measurement), and why.
const S = [
  { key: 'select-merge', title: 'Sorts a list into increasing order.', input: SCRAMBLED,
    a: SELECTION('sort_a'),
    b: ['def sort_b(a, n):', '    if n < 2:', '        return a', '    mid = n // 2', '    left = sort_b(a[:mid], mid)', '    right = sort_b(a[mid:], n - mid)', '    out = make_list()', '    i = j = 0', '    while i < len(left) and j < len(right):', '        if left[i] <= right[j]:', '            out.append(left[i])', '            i += 1', '        else:', '            out.append(right[j])', '            j += 1', '    return out + left[i:] + right[j:]'],
    steps: { a: 'n^2', b: 'n log n' }, memory: { a: '1', b: 'n' },
    why: { a: 'Selection sort scans everything not yet sorted to find the smallest, once for every position.', b: 'Merge sort halves the list until the pieces are single items (log n levels), then merges each level in n steps.', memA: 'It swaps items in place, keeping a few counters.', memB: 'The halves and the merged lists are new lists, about n items at a time.' },
    moral: 'Splitting the work in half, again and again, beats scanning everything for every item.' },
  { key: 'insert-builtin', title: 'Sorts a list into increasing order.', input: SCRAMBLED,
    a: INSERTION('sort_a'),
    b: ['def sort_b(a, n):', '    return sorted(a)'],
    steps: { a: 'n^2', b: 'n log n' }, memory: { a: '1', b: 'n' },
    why: { a: 'Insertion sort slides each item left past every larger one; in a scrambled list that is about half of those before it.', b: 'Python\'s sorted() (Timsort, a cousin of merge sort) makes about n log n comparisons; here each comparison is counted as a step.', memA: 'It moves items within the list, keeping a few numbers.', memB: 'sorted() builds a new list of all n items.' },
    moral: 'Use the built-in sort: it is the n log n you would otherwise have to write.' },
  { key: 'insert-on-sorted', title: 'Sorts a list that happens to be in order already.', input: IN_ORDER,
    a: INSERTION('sort_a'),
    b: SELECTION('sort_b'),
    steps: { a: 'n', b: 'n^2' }, memory: { a: '1', b: '1' },
    why: { a: 'Each item is already bigger than the one before it, so the inner loop stops at once: one check per item.', b: 'Selection sort still scans the whole unsorted part for every position, sorted or not.', memA: 'A few numbers.', memB: 'A few numbers.' },
    moral: 'Insertion sort is quick on data that is already nearly in order.' },
  { key: 'bubble-flag', title: 'Sorts a list that happens to be in order already.', input: IN_ORDER,
    a: ['def sort_a(a, n):', '    for i in range(n - 1):', '        for j in range(n - 1 - i):', '            if a[j] > a[j + 1]:', '                a[j], a[j + 1] = a[j + 1], a[j]', '    return a'],
    b: ['def sort_b(a, n):', '    for i in range(n - 1):', '        swapped = False', '        for j in range(n - 1 - i):', '            if a[j] > a[j + 1]:', '                a[j], a[j + 1] = a[j + 1], a[j]', '                swapped = True', '        if not swapped:', '            return a', '    return a'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: '1', b: '1' },
    why: { a: 'It makes every pass, comparing neighbors each time, even when nothing moves.', b: 'One pass with no swaps proves the list is in order, so it stops after a single pass.', memA: 'Two counters.', memB: 'Two counters and a flag.' },
    moral: 'Stop as soon as you know you are done.' },
  { key: 'sort-then-search', title: 'Counts how many of the n numbers 0, 2, 4, … are in the list.', input: (name) => `${name}(make_list(scrambled(n)), n)`,
    a: ['def found_a(a, n):', '    c = 0', '    for i in range(n):', '        if 2 * i in a:', '            c += 1', '    return c'],
    b: ['def found_b(a, n):', '    s = sorted(a)', '    c = 0', '    for i in range(n):', '        want = 2 * i', '        lo, hi = 0, n', '        while lo < hi:', '            mid = (lo + hi) // 2', '            if s[mid] < want:', '                lo = mid + 1', '            else:', '                hi = mid', '        if lo < n and s[lo] == want:', '            c += 1', '    return c'],
    steps: { a: 'n^2', b: 'n log n' }, memory: { a: '1', b: 'n' },
    why: { a: '“in” on an unsorted list walks it from the front, once for each of n numbers.', b: 'Sorting once costs n log n; after that, each binary search halves the list: log n steps, n times.', memA: 'One count.', memB: 'A sorted copy of all n items.' },
    moral: 'Sort once, search many times.' },
  { key: 'top-three', title: 'Finds the three largest numbers, smallest first.', input: SCRAMBLED,
    a: ['def top3_a(a, n):', '    return sorted(a)[-3:]'],
    b: ['def top3_b(a, n):', '    best = make_list([-1, -1, -1])', '    for x in a:', '        if x > best[0]:', '            best[0] = x', '            best.sort()', '    return best'],
    steps: { a: 'n log n', b: 'n' }, memory: { a: 'n', b: '1' },
    why: { a: 'It sorts the whole list to keep three items.', b: 'One pass, keeping only the best three so far; sorting three items is a few steps.', memA: 'A sorted copy of all n items.', memB: 'Three numbers.' },
    moral: 'Don\'t sort everything when you need only a few.' },
  { key: 'median', title: 'Finds the middle value: the one with exactly n // 2 values below it.', input: SCRAMBLED,
    a: ['def middle_a(a, n):', '    return sorted(a)[n // 2]'],
    b: ['def middle_b(a, n):', '    for x in a:', '        smaller = 0', '        for y in a:', '            if y < x:', '                smaller += 1', '        if smaller == n // 2:', '            return x'],
    steps: { a: 'n log n', b: 'n^2' }, memory: { a: 'n', b: '1' },
    why: { a: 'Sorting puts the middle value at position n // 2.', b: 'For each candidate it counts every smaller value: a loop inside a loop, until it hits the middle one.', memA: 'A sorted copy of all n items.', memB: 'Two numbers.' },
    moral: 'Counting against every item is a loop inside a loop; sorting first is cheaper.' },
];

// Tracing: a classic algorithm on a short list. `stop` turns the code into the version that stops
// after k passes (same code, only the pass count capped), so every choice comes from running it.
const T = {
  selection: { name: 'Selection sort', lines: ['def selection_sort(a):', '    n = len(a)', '    for i in range(n - 1):', '        smallest = i', '        for j in range(i + 1, n):', '            if a[j] < a[smallest]:', '                smallest = j', '        a[i], a[smallest] = a[smallest], a[i]', '    return a'],
    loop: '    for i in range(n - 1):', capped: (k) => `    for i in range(min(n - 1, ${k})):`,
    how: 'Each pass finds the smallest of the items not yet placed and swaps it into the next position.', moral: 'Selection sort fixes one position per pass, from the front.' },
  insertion: { name: 'Insertion sort', lines: ['def insertion_sort(a):', '    for i in range(1, len(a)):', '        x = a[i]', '        j = i - 1', '        while j >= 0 and a[j] > x:', '            a[j + 1] = a[j]', '            j -= 1', '        a[j + 1] = x', '    return a'],
    loop: '    for i in range(1, len(a)):', capped: (k) => `    for i in range(1, min(len(a), ${k + 1})):`,
    how: 'Each pass takes the next item and slides it left into place among the items before it, which are already in order.', moral: 'Insertion sort grows a sorted part at the front, one item per pass.' },
  bubble: { name: 'Bubble sort', lines: ['def bubble_sort(a):', '    n = len(a)', '    for i in range(n - 1):', '        for j in range(n - 1 - i):', '            if a[j] > a[j + 1]:', '                a[j], a[j + 1] = a[j + 1], a[j]', '    return a'],
    loop: '    for i in range(n - 1):', capped: (k) => `    for i in range(min(n - 1, ${k})):`,
    how: 'Each pass compares neighbors left to right and swaps any out of order, so the largest remaining item ends up at the end.', moral: 'Bubble sort fixes one position per pass, from the back.' },
};
const OTHER = { selection: 'bubble', insertion: 'selection', bubble: 'selection' };
const BINARY = ['def binary_search(a, want):', '    lo, hi = 0, len(a)', '    loops = 0', '    while lo < hi:', '        loops += 1', '        mid = (lo + hi) // 2', '        if a[mid] == want:', '            return loops', '        if a[mid] < want:', '            lo = mid + 1', '        else:', '            hi = mid', '    return loops'];

function plan({ rng, raw, harness, seed, weeks }) {
  const fmt = (x) => x.toLocaleString('en-US');
  const show = (xs) => `[${xs.join(', ')}]`;

  // ---------- two ways: measure every version
  const call = (s, v) => s.input(/def (\w+)\(/.exec(s[v][0])[1]);
  const opSizes = (cls) => (cls === 'n^2' ? [32, 64, 128, 256] : [64, 128, 256, 512, 1024]);
  const memSizes = (cls) => (cls === 'n^2' ? [64, 128, 256, 512] : [1000, 2000, 4000, 8000, 16000]);
  const jobs = S.flatMap((s) => ['a', 'b'].flatMap((v) => {
    const code = harness(s[v], call(s, v));
    return [
      { key: `${s.key}:${v}:ops`, code, sizes: opSizes(s.steps[v]), measure: 'ops' },
      { key: `${s.key}:${v}:small`, code, sizes: [SMALL_N, SMALL_N + 1], measure: 'ops' },
      { key: `${s.key}:${v}:mem`, code, sizes: memSizes(s.steps[v]), measure: 'mem' },
    ];
  }));
  const res = raw(jobs);
  const sizesOf = Object.fromEntries(jobs.map((j) => [j.key, j.sizes]));
  for (const s of S) for (const v of ['a', 'b']) {
    const steps = res[`${s.key}:${v}:ops`].class;
    const mem = res[`${s.key}:${v}:mem`].class;
    if (steps !== s.steps[v]) throw new Error(`${s.key} ${v}: steps measured ${steps}, claimed ${s.steps[v]}`);
    if (mem !== s.memory[v]) throw new Error(`${s.key} ${v}: memory measured ${mem}, claimed ${s.memory[v]}`);
  }
  const evidence = (s, v, what) => {
    const key = `${s.key}:${v}:${what}`;
    const vals = res[key].values;
    const z = sizesOf[key];
    const unit = what === 'mem' ? 'bytes' : 'steps';
    if (what === 'mem' && s.memory[v] === '1') return `Measured: never more than 2 KB extra, from n = ${fmt(z[0])} to n = ${fmt(z.at(-1))}.`;
    const ratio = vals.at(-1) / vals[0];
    return `Measured: n = ${fmt(z[0])} took ${fmt(vals[0])} ${unit}, n = ${fmt(z.at(-1))} took ${fmt(vals.at(-1))} (×${ratio >= 10 ? fmt(Math.round(ratio)) : ratio.toFixed(1)} for ×${fmt(z.at(-1) / z[0])} the input).`;
  };
  const curve = (r, right) => {
    const others = RANK.filter((c) => c !== right).sort((x, y) => Math.abs(RANK.indexOf(x) - RANK.indexOf(right)) - Math.abs(RANK.indexOf(y) - RANK.indexOf(right))).slice(0, 3);
    const picks = r.shuffle([right, ...others]);
    return { choices: picks.map((c) => ({ cls: c, label: LABEL[c] })), answer: picks.indexOf(right) };
  };
  const at256 = (s, v) => res[`${s.key}:${v}:ops`].values[sizesOf[`${s.key}:${v}:ops`].indexOf(256)];
  const small = (s, v) => res[`${s.key}:${v}:small`].values[0];
  const WHICH = ['Version A', 'Version B', 'About the same'];
  const Q = {
    stepsA: (s, r) => ({ label: 'Big-O', kind: 'curve', lens: 'compute', prompt: 'As n grows, how do the steps of version A grow?', ...curve(r, s.steps.a), explanation: `${s.why.a} That is ${LABEL[s.steps.a]}. ${evidence(s, 'a', 'ops')}` }),
    stepsB: (s, r) => ({ label: 'Big-O', kind: 'curve', lens: 'compute', prompt: 'As n grows, how do the steps of version B grow?', ...curve(r, s.steps.b), explanation: `${s.why.b} That is ${LABEL[s.steps.b]}. ${evidence(s, 'b', 'ops')}` }),
    large: (s) => {
      const d = RANK.indexOf(s.steps.a) - RANK.indexOf(s.steps.b);
      const answer = d > 0 ? 1 : d < 0 ? 0 : 2;
      const verdict = answer === 2 ? `Both grow as ${LABEL[s.steps.a]}, so neither pulls away.` : `Version ${answer ? 'B' : 'A'} grows as ${LABEL[s.steps[answer ? 'b' : 'a']]} and version ${answer ? 'A' : 'B'} as ${LABEL[s.steps[answer ? 'a' : 'b']]}, so for large n version ${answer ? 'B' : 'A'} wins, by more and more.`;
      return { label: 'Versus', kind: 'number', lens: 'compute', prompt: 'For a very large n, which version takes fewer steps?', choices: WHICH.map((label) => ({ label })), answer,
        explanation: `${verdict} Measured at n = 256: version A took ${fmt(at256(s, 'a'))} steps and version B took ${fmt(at256(s, 'b'))}.` };
    },
    small: (s) => {
      const a = small(s, 'a');
      const b = small(s, 'b');
      const answer = a < b ? 0 : 1;
      const large = RANK.indexOf(s.steps.a) - RANK.indexOf(s.steps.b);
      const flips = (large > 0 && answer === 0) || (large < 0 && answer === 1);
      return { label: 'Small n', kind: 'number', lens: 'compute', prompt: `At n = ${SMALL_N}, which version takes fewer steps?`, choices: WHICH.slice(0, 2).map((label) => ({ label })), answer,
        explanation: `Measured at n = ${SMALL_N}: version A took ${a} steps and version B took ${b}. ${flips ? `Growth is not the whole story: version ${answer ? 'B' : 'A'} has less work to start with, so it wins while n is small, even though it loses for large n.` : `Version ${answer ? 'B' : 'A'} wins here too, as it does for large n.`}` };
    },
    memA: (s, r) => ({ label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'As n grows, how does the extra memory version A holds grow?', ...curve(r, s.memory.a), explanation: `${s.why.memA} That is ${LABEL[s.memory.a]}. ${evidence(s, 'a', 'mem')}` }),
    memB: (s, r) => ({ label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'As n grows, how does the extra memory version B holds grow?', ...curve(r, s.memory.b), explanation: `${s.why.memB} That is ${LABEL[s.memory.b]}. ${evidence(s, 'b', 'mem')}` }),
  };
  const usable = (s, k) => k !== 'small' || small(s, 'a') !== small(s, 'b');
  const pairContext = (s) => ({ kind: 'code', title: `${s.title} Two versions give the same answer:`, lines: [...s.a, '', ...s.b], call: call(s, 'a') });

  // ---------- tracing: draw short lists, run every version, keep a list whose choices all differ
  const runCode = (lines, callText) => harness(lines, callText);
  const sortJobs = (key, alg, xs) => {
    const t = T[alg];
    const cap = (k, algo = alg) => T[algo].lines.map((l) => (l === T[algo].loop ? T[algo].capped(k) : l));
    const fn = (algo) => /def (\w+)\(/.exec(T[algo].lines[0])[1];
    const arg = `make_list(${show(xs)})`;
    return [
      { key: `${key}:p1`, code: runCode(cap(1), `${fn(alg)}(${arg})`), sizes: [0], measure: 'result' },
      { key: `${key}:p2`, code: runCode(cap(2), `${fn(alg)}(${arg})`), sizes: [0], measure: 'result' },
      { key: `${key}:all`, code: runCode(t.lines, `${fn(alg)}(${arg})`), sizes: [0], measure: 'result' },
      { key: `${key}:o1`, code: runCode(cap(1, OTHER[alg]), `${fn(OTHER[alg])}(${arg})`), sizes: [0], measure: 'result' },
      { key: `${key}:o2`, code: runCode(cap(2, OTHER[alg]), `${fn(OTHER[alg])}(${arg})`), sizes: [0], measure: 'result' },
    ];
  };
  const listOf = (r, k = 5) => r.shuffle([...Array(20).keys()].map((i) => i + 1)).slice(0, k);
  // A sort trace: questions after one pass and after two passes.
  function sortTrace(alg, label) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = rng(`${seed}:${label}:${attempt}`);
      const xs = listOf(r);
      const key = `${label}:${attempt}`;
      const out = raw(sortJobs(key, alg, xs));
      const v = (k) => out[`${key}:${k}`].result;
      const original = show(xs);
      const q = (k) => {
        const right = v(`p${k}`);
        const wrong = [...new Set([original, v('all'), v(`o${k}`), v(`p${3 - k}`)])].filter((x) => x !== right);
        if (wrong.length < 3) return null;
        const choices = r.shuffle([right, ...wrong.slice(0, 3)]);
        const t = T[alg];
        return { label: 'Trace', kind: 'number', lens: 'compute', prompt: `What is the list after ${k === 1 ? 'the first pass' : 'two passes'} of the outer loop?`, choices: choices.map((label) => ({ label })), answer: choices.indexOf(right),
          explanation: `${t.how} Run on ${original}, ${k === 1 ? 'one pass gives' : 'two passes give'} ${right}.${right === v('all') ? '' : ` Sorted would be ${v('all')}.`}` };
      };
      // Each pass should visibly change the list, so the first pass teaches something.
      if (v('p1') === original || v('p2') === v('p1')) continue;
      const q1 = q(1);
      const q2 = q(2);
      if (q1 && q2) return { context: { kind: 'code', title: `${T[alg].name}, run on the list ${original}:`, lines: T[alg].lines }, q1, q2, moral: T[alg].moral };
    }
    throw new Error(`${label}: no list gave four different choices`);
  }
  // A binary search trace: how many times the loop runs, for a number found and one missing.
  function searchTrace(label) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = rng(`${seed}:${label}:${attempt}`);
      const xs = listOf(r, 15).sort((a, b) => a - b).map((x) => x * 3);
      const found = r.pick(xs.slice(1, -1).filter((x, i) => i !== 6));
      const missing = r.pick(xs.slice(0, -1)) + 1;
      const key = `${label}:${attempt}`;
      const arg = `make_list(${show(xs)})`;
      const out = raw([
        { key: `${key}:f`, code: harness(BINARY, `binary_search(${arg}, ${found})`), sizes: [0], measure: 'result' },
        { key: `${key}:m`, code: harness(BINARY, `binary_search(${arg}, ${missing})`), sizes: [0], measure: 'result' },
      ]);
      const loopsF = Number(out[`${key}:f`].result);
      const loopsM = Number(out[`${key}:m`].result);
      const position = xs.indexOf(found) + 1; // what a front-to-back search would take
      const mk = (want, right, wrongs, how) => {
        const wrong = [...new Set(wrongs.map(String))].filter((x) => x !== String(right));
        if (wrong.length < 3) return null;
        const choices = r.shuffle([String(right), ...wrong.slice(0, 3)]);
        return { label: 'Trace', kind: 'number', lens: 'compute', prompt: `How many times does the while loop run for binary_search(a, ${want})?`, choices: choices.map((label) => ({ label })), answer: choices.indexOf(String(right)), explanation: how };
      };
      const qf = mk(found, loopsF, [position, 15, 1, 8, loopsF + 1], `Each pass looks at the middle of what is left and throws away the half that can't hold ${found}. Running it, the loop runs ${loopsF} times. Walking from the front would have taken ${position}.`);
      const qm = mk(missing, loopsM, [15, 1, 8, loopsM - 1, loopsM + 1], `${missing} isn't in the list, so the search halves the range until nothing is left. Running it, the loop runs ${loopsM} times: about log₂ 15, not 15.`);
      if (qf && qm && position !== loopsF) return { context: { kind: 'code', title: `Binary search on the sorted list a = ${show(xs)}:`, lines: BINARY }, q1: qf, q2: qm, moral: 'Binary search halves what is left each time: 15 items take at most 4 looks.' };
    }
    throw new Error(`${label}: no list worked`);
  }
  const traceDay = (kind, label) => (kind === 'binary' ? searchTrace(label) : sortTrace(kind, label));

  // ---------- the weeks: each weekday asks two questions, the Sunday capstone three
  const by = Object.fromEntries(S.map((s) => [s.key, s]));
  const WEEKS = [
    [['trace', 'selection'], ['insert-on-sorted', 'stepsA', 'stepsB'], ['select-merge', 'stepsA', 'stepsB'], ['trace', 'binary'], ['top-three', 'stepsA', 'large'], ['insert-builtin', 'stepsB', 'memB'], ['sort-then-search', 'stepsA', 'stepsB', 'large']],
    [['trace', 'insertion'], ['bubble-flag', 'stepsA', 'stepsB'], ['median', 'stepsB', 'large'], ['trace', 'bubble'], ['select-merge', 'large', 'memB'], ['insert-builtin', 'stepsA', 'large'], ['top-three', 'stepsB', 'memA', 'small']],
  ];
  const days = WEEKS.slice(0, weeks).flatMap((week, w) => week.map(([key, ...asks], i) => {
    if (key === 'trace') {
      const t = traceDay(asks[0], `d${w}:${i}`);
      return { level: i + 1, context: t.context, parts: [t.q1, { ...t.q2, moral: t.moral }] };
    }
    const s = by[key];
    const r = rng(`${seed}:${w}:${i}`);
    for (const k of asks) if (!usable(s, k)) throw new Error(`${key}: the same steps at n = ${SMALL_N}`);
    const parts = asks.map((k) => Q[k](s, r));
    parts[parts.length - 1].moral = s.moral;
    return { level: i + 1, context: pairContext(s), parts };
  }));

  // ---------- Unlimited: every pair question not asked in the weeks, and fresh lists to trace
  const asked = new Set(WEEKS.flatMap((week) => week.filter(([key]) => key !== 'trace').flatMap(([key, ...asks]) => asks.map((k) => `${key}|${k}`))));
  const r = rng(`${seed}:u`);
  const LEVEL = { stepsA: 1, stepsB: 1, large: 2, memA: 2, memB: 2, small: 3 };
  const pairs = S.flatMap((s) => Object.keys(Q).filter((k) => !asked.has(`${s.key}|${k}`) && usable(s, k))
    .map((k) => ({ level: LEVEL[k], context: pairContext(s), question: Q[k](s, r), moral: s.moral })));
  const traces = ['selection', 'insertion', 'bubble', 'binary'].flatMap((kind) => [0, 1, 2].flatMap((k) => {
    const t = traceDay(kind, `u:${kind}:${k}`);
    return [{ level: 1, context: t.context, question: t.q1, moral: t.moral }, { level: kind === 'binary' ? 2 : 1, context: t.context, question: t.q2, moral: t.moral }];
  }));
  return { days, unlimited: [...traces, ...pairs] };
}

module.exports = { key: 'sorting', concept: 'sorting', weeks: 2, plan };
