// Pool: two ways to do the same job. Version A and version B give the same answer; how do their
// steps grow, which wins for large n, which wins at n = 4, and what memory does each hold?
// Every answer is measured by running both versions (tools/measure.py): steps at five sizes for the
// growth class, steps at n = 4 for the small case, and peak memory for the memory class.
'use strict';

const RANK = ['1', 'log n', 'n', 'n log n', 'n^2', 'n^3'];
const LABEL = { 1: 'O(1)', 'log n': 'O(log n)', n: 'O(n)', 'n log n': 'O(n log n)', 'n^2': 'O(n²)', 'n^3': 'O(n³)' };
const SMALL_N = 4;

// Each scenario: a job, version A and version B (each a function f(a, n), where a is the list
// 0, 1, ..., n - 1), the growth class of each one's steps and memory, and why.
const S = [
  { key: 'repeat', title: 'Says whether a list holds the same value twice.',
    a: ['def has_repeat_a(a, n):', '    for i in range(n):', '        for j in range(i + 1, n):', '            if a[i] == a[j]:', '                return True', '    return False'],
    b: ['def has_repeat_b(a, n):', '    seen = set()', '    for x in a:', '        if x in seen:', '            return True', '        seen.add(x)', '    return False'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: '1', b: 'n' },
    why: { a: 'It compares every pair of items.', b: 'It looks at each item once; checking a set takes one step however big it is.', memA: 'Two loop counters.', memB: 'A set that grows to hold every item.' },
    moral: 'A set trades memory for time, and usually wins.' },
  { key: 'lookup', title: 'Counts how many of the list\'s items, taken from the end, are in the list.',
    a: ['def count_in_a(a, n):', '    c = 0', '    for i in range(n):', '        if a[n - 1 - i] in a:', '            c += 1', '    return c'],
    b: ['def count_in_b(a, n):', '    s = set(a)', '    c = 0', '    for i in range(n):', '        if a[n - 1 - i] in s:', '            c += 1', '    return c'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: '1', b: 'n' },
    why: { a: '“in” on a list walks the list from the front, once for each of n items.', b: 'The set is built once in n steps; after that each check is one step.', memA: 'One count.', memB: 'A set of all n items.' },
    moral: 'Searching a list inside a loop is a loop inside a loop.' },
  { key: 'search', title: 'Counts how many of 0, 1, ..., n - 1 are in a sorted list.',
    a: ['def found_a(a, n):', '    c = 0', '    for i in range(n):', '        if i in a:', '            c += 1', '    return c'],
    b: ['def found_b(a, n):', '    c = 0', '    for i in range(n):', '        lo, hi = 0, n', '        while hi - lo > 1:', '            mid = (lo + hi) // 2', '            if a[mid] > i:', '                hi = mid', '            else:', '                lo = mid', '        if a[lo] == i:', '            c += 1', '    return c'],
    steps: { a: 'n^2', b: 'n log n' }, memory: { a: '1', b: '1' },
    why: { a: 'Each search walks the list from the front.', b: 'Each search halves the list until one item is left: log n steps, n times.', memA: 'One count.', memB: 'A few numbers, whatever n is.' },
    moral: 'The cleverer method can lose on small inputs and still win where it matters.' },
  { key: 'power', title: 'Raises 1.0001 to the power n.',
    a: ['def power_a(a, n):', '    r = 1.0', '    for i in range(n):', '        r = r * 1.0001', '    return r'],
    b: ['def power_b(a, n):', '    r = 1.0', '    x = 1.0001', '    k = n', '    while k > 0:', '        if k % 2 == 1:', '            r = r * x', '        x = x * x', '        k = k // 2', '    return r'],
    steps: { a: 'n', b: 'log n' }, memory: { a: '1', b: '1' },
    why: { a: 'One multiplication for each power.', b: 'Squaring doubles the power each time, so k halves each pass.', memA: 'One number.', memB: 'Three numbers.' },
    moral: 'Halving the problem each pass beats chipping at it, once the problem is big enough.' },
  { key: 'tally', title: 'Counts how often each value appears in a list.',
    a: ['def tally_a(a, n):', '    counts = {}', '    for x in a:', '        counts[x] = a.count(x)', '    return counts'],
    b: ['def tally_b(a, n):', '    counts = {}', '    for x in a:', '        counts[x] = counts.get(x, 0) + 1', '    return counts'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: 'n', b: 'n' },
    why: { a: '“count” walks the whole list, once for every item.', b: 'One pass, adding one to a count as it goes.', memA: 'A count for each value.', memB: 'A count for each value.' },
    moral: 'A built-in that walks the list is still a walk.' },
  { key: 'reverse', title: 'Makes a reversed copy of a list.',
    a: ['def reversed_a(a, n):', '    out = make_list()', '    for x in a:', '        out.insert(0, x)', '    return out'],
    b: ['def reversed_b(a, n):', '    out = make_list()', '    for i in range(n):', '        out.append(a[n - 1 - i])', '    return out'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: 'n', b: 'n' },
    why: { a: 'Each insert at the front moves every item already there.', b: 'Adding at the end moves nothing.', memA: 'The new list of n items.', memB: 'The new list of n items.' },
    moral: 'The front of a list is the expensive end.' },
  { key: 'queue', title: 'Adds up a list, serving its items first in, first out.',
    a: ['def serve_a(a, n):', '    q = a[:]', '    t = 0', '    while q:', '        t = t + q.pop(0)', '    return t'],
    b: ['def serve_b(a, n):', '    t = 0', '    front = 0', '    while front < n:', '        t = t + a[front]', '        front = front + 1', '    return t'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: 'n', b: '1' },
    why: { a: 'Each pop(0) moves every item left behind it.', b: 'A number that marks the front moves instead of the items.', memA: 'A copy of the list.', memB: 'Two numbers.' },
    moral: 'Move a marker, not the data.' },
  { key: 'extremes', title: 'Finds the smallest and the largest value.',
    a: ['def extremes_a(a, n):', '    return min(a), max(a)'],
    b: ['def extremes_b(a, n):', '    lo = a[0]', '    hi = a[0]', '    for x in a:', '        if x < lo:', '            lo = x', '        if x > hi:', '            hi = x', '    return lo, hi'],
    steps: { a: 'n', b: 'n' }, memory: { a: '1', b: '1' },
    why: { a: 'Two passes over the list.', b: 'One pass, with two checks per item.', memA: 'Nothing kept.', memB: 'Two numbers.' },
    moral: 'Two passes or one: the same growth, so measure before you rewrite.' },
  { key: 'prefix', title: 'Adds up the first k items, for every k from 1 to n.',
    a: ['def first_sums_a(a, n):', '    out = make_list()', '    for k in range(1, n + 1):', '        out.append(sum(a[:k]))', '    return out'],
    b: ['def first_sums_b(a, n):', '    out = make_list()', '    t = 0', '    for x in a:', '        t = t + x', '        out.append(t)', '    return out'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: 'n', b: 'n' },
    why: { a: 'Each sum copies and adds up k items again.', b: 'Each total is the last one plus one item.', memA: 'n totals, and a copy of up to n items.', memB: 'n totals.' },
    moral: 'Keep the answer you already have.' },
  { key: 'locate', title: 'Finds where n // 2 sits in a sorted list.',
    a: ['def locate_a(a, n):', '    want = n // 2', '    for i in range(n):', '        if a[i] >= want:', '            return i', '    return n'],
    b: ['def locate_b(a, n):', '    want = n // 2', '    lo, hi = 0, n', '    while lo < hi:', '        mid = (lo + hi) // 2', '        if a[mid] < want:', '            lo = mid + 1', '        else:', '            hi = mid', '    return lo'],
    steps: { a: 'n', b: 'log n' }, memory: { a: '1', b: '1' },
    why: { a: 'It walks halfway through the list.', b: 'Each step halves what is left.', memA: 'Two numbers.', memB: 'A few numbers.' },
    moral: 'Sorted data is a promise; binary search collects on it.' },
  { key: 'squares', title: 'Adds up the squares of the items.',
    a: ['def square_sum_a(a, n):', '    sq = make_list()', '    for x in a:', '        sq.append(x * x)', '    return sum(sq)'],
    b: ['def square_sum_b(a, n):', '    t = 0', '    for x in a:', '        t = t + x * x', '    return t'],
    steps: { a: 'n', b: 'n' }, memory: { a: 'n', b: '1' },
    why: { a: 'One pass to build the squares, one to add them.', b: 'One pass.', memA: 'A list of n squares.', memB: 'One running total.' },
    moral: 'Same speed, different memory: a list you only add up need not exist.' },
  { key: 'sorted', title: 'Says whether a list is in order.',
    a: ['def in_order_a(a, n):', '    for i in range(n):', '        for j in range(i + 1, n):', '            if a[i] > a[j]:', '                return False', '    return True'],
    b: ['def in_order_b(a, n):', '    for i in range(n - 1):', '        if a[i] > a[i + 1]:', '            return False', '    return True'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: '1', b: '1' },
    why: { a: 'It checks every pair.', b: 'If each neighbor is in order, the whole list is.', memA: 'Two counters.', memB: 'One counter.' },
    moral: 'Checking neighbors is enough when order passes along.' },
  { key: 'pair-sum', title: 'Says whether two different items add up to -1.',
    a: ['def pair_sum_a(a, n):', '    for i in range(n):', '        for j in range(i + 1, n):', '            if a[i] + a[j] == -1:', '                return True', '    return False'],
    b: ['def pair_sum_b(a, n):', '    seen = set()', '    for x in a:', '        if -1 - x in seen:', '            return True', '        seen.add(x)', '    return False'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: '1', b: 'n' },
    why: { a: 'It tries every pair.', b: 'For each item it asks the set whether its partner came earlier.', memA: 'Two counters.', memB: 'A set of every item seen.' },
    moral: 'Ask “have I seen my partner?” instead of trying every pair.' },
  { key: 'rotate', title: 'Moves the first half of a list to the end.',
    a: ['def rotate_a(a, n):', '    q = a[:]', '    for i in range(n // 2):', '        q.append(q.pop(0))', '    return q'],
    b: ['def rotate_b(a, n):', '    k = n // 2', '    return a[k:] + a[:k]'],
    steps: { a: 'n^2', b: 'n' }, memory: { a: 'n', b: 'n' },
    why: { a: 'Each pop(0) moves every other item, n ÷ 2 times.', b: 'Two slices copy each item once.', memA: 'A copy of the list.', memB: 'The new list.' },
    moral: 'Rearranging one item at a time costs a whole list each time.' },
];

function plan({ rng, raw, harness, seed, weeks }) {
  const call = (lines) => `${/def (\w+)\(/.exec(lines[0])[1]}(make_list(range(n)), n)`;
  const opSizes = (cls) => (cls === 'n^2' ? [32, 64, 128, 256] : [64, 128, 256, 512, 1024]);
  const memSizes = (s, v) => (s.steps[v] === 'n^2' ? [64, 128, 256, 512] : [1000, 2000, 4000, 8000, 16000]);
  const jobs = S.flatMap((s) => ['a', 'b'].flatMap((v) => {
    const code = harness(s[v], call(s[v]));
    return [
      { key: `${s.key}:${v}:ops`, code, sizes: opSizes(s.steps[v]), measure: 'ops' },
      { key: `${s.key}:${v}:small`, code, sizes: [SMALL_N, SMALL_N + 1], measure: 'ops' },
      { key: `${s.key}:${v}:mem`, code, sizes: memSizes(s, v), measure: 'mem' },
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

  const fmt = (x) => x.toLocaleString('en-US');
  const V = { a: 'A', b: 'B' };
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
  // n = 256 is measured for every version, whatever its growth.
  const at256 = (s, v) => res[`${s.key}:${v}:ops`].values[sizesOf[`${s.key}:${v}:ops`].indexOf(256)];
  const small = (s, v) => res[`${s.key}:${v}:small`].values[0];
  const WHICH = ['Version A', 'Version B', 'About the same'];
  const Q = {
    stepsA: (s, r) => ({ label: 'Big-O', kind: 'curve', lens: 'compute', prompt: 'As n grows, how do the steps of version A grow?', ...curve(r, s.steps.a), explanation: `${s.why.a} That is ${LABEL[s.steps.a]}. ${evidence(s, 'a', 'ops')}` }),
    stepsB: (s, r) => ({ label: 'Big-O', kind: 'curve', lens: 'compute', prompt: 'As n grows, how do the steps of version B grow?', ...curve(r, s.steps.b), explanation: `${s.why.b} That is ${LABEL[s.steps.b]}. ${evidence(s, 'b', 'ops')}` }),
    large: (s) => {
      const d = RANK.indexOf(s.steps.a) - RANK.indexOf(s.steps.b);
      const answer = d > 0 ? 1 : d < 0 ? 0 : 2;
      const verdict = answer === 2 ? `Both grow as ${LABEL[s.steps.a]}, so neither pulls away; only a constant factor separates them.` : `Version ${answer ? 'B' : 'A'} grows as ${LABEL[s.steps[answer ? 'b' : 'a']]} and version ${answer ? 'A' : 'B'} as ${LABEL[s.steps[answer ? 'a' : 'b']]}, so for large n version ${answer ? 'B' : 'A'} wins, by more and more.`;
      return { label: 'Versus', kind: 'number', lens: 'compute', prompt: 'For a very large n, which version takes fewer steps?', choices: WHICH.map((label) => ({ label })), answer,
        explanation: `${verdict} Measured at n = 256: version A took ${fmt(at256(s, 'a'))} steps and version B took ${fmt(at256(s, 'b'))}.` };
    },
    small: (s) => {
      const a = small(s, 'a');
      const b = small(s, 'b');
      if (a === b) throw new Error(`${s.key}: the same steps at n = ${SMALL_N}`);
      const answer = a < b ? 0 : 1;
      const large = RANK.indexOf(s.steps.a) - RANK.indexOf(s.steps.b);
      const flips = (large > 0 && answer === 0) || (large < 0 && answer === 1);
      return { label: 'Small n', kind: 'number', lens: 'compute', prompt: `At n = ${SMALL_N}, which version takes fewer steps?`, choices: WHICH.slice(0, 2).map((label) => ({ label })), answer,
        explanation: `Measured at n = ${SMALL_N}: version A took ${a} steps and version B took ${b}. ${large === 0 ? 'Both grow at the same rate, so the one with fewer steps per item stays ahead at every size.' : flips ? `Growth is not the whole story: version ${answer ? 'B' : 'A'} has fewer steps to start with, so it wins while n is small, even though it loses for large n.` : `Version ${answer ? 'B' : 'A'} wins here too, as it does for large n.`}` };
    },
    memA: (s, r) => ({ label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'As n grows, how does the extra memory version A holds grow?', ...curve(r, s.memory.a), explanation: `${s.why.memA} That is ${LABEL[s.memory.a]}. ${evidence(s, 'a', 'mem')}` }),
    memB: (s, r) => ({ label: 'Memory', kind: 'curve', lens: 'memory', prompt: 'As n grows, how does the extra memory version B holds grow?', ...curve(r, s.memory.b), explanation: `${s.why.memB} That is ${LABEL[s.memory.b]}. ${evidence(s, 'b', 'mem')}` }),
  };

  const by = Object.fromEntries(S.map((s) => [s.key, s]));
  // Four weeks. Each weekday asks two questions about one pair, the capstone three; the week
  // climbs from a plain growth question to the crossover and memory trade-offs.
  const WEEKS = [
    [['extremes', 'stepsA', 'large'], ['power', 'stepsB', 'large'], ['repeat', 'stepsA', 'memB'], ['queue', 'large', 'memA'], ['locate', 'stepsB', 'small'], ['squares', 'large', 'memA'], ['search', 'stepsB', 'large', 'small']],
    [['sorted', 'stepsB', 'large'], ['reverse', 'stepsA', 'large'], ['tally', 'stepsA', 'memB'], ['pair-sum', 'large', 'memB'], ['power', 'stepsA', 'small'], ['prefix', 'stepsA', 'memB'], ['lookup', 'stepsA', 'large', 'memB']],
    [['locate', 'stepsA', 'large'], ['rotate', 'stepsB', 'large'], ['extremes', 'stepsB', 'small'], ['repeat', 'large', 'small'], ['search', 'stepsA', 'memB'], ['queue', 'stepsA', 'memB'], ['tally', 'stepsB', 'large', 'small']],
    [['sorted', 'stepsA', 'small'], ['squares', 'stepsA', 'memB'], ['pair-sum', 'stepsA', 'small'], ['reverse', 'stepsB', 'memA'], ['lookup', 'stepsB', 'small'], ['prefix', 'large', 'small'], ['rotate', 'stepsA', 'small', 'memA']],
  ];
  const context = (s) => ({ kind: 'code', title: `${s.title} Two versions give the same answer:`, lines: [...s.a, '', ...s.b], call: call(s.a) });
  const days = WEEKS.slice(0, weeks).flatMap((week, w) => week.map(([key, ...asks], i) => {
    const s = by[key];
    const r = rng(`${seed}:${w}:${i}`);
    const parts = asks.map((k) => Q[k](s, r));
    parts[parts.length - 1].moral = s.moral;
    return { level: i + 1, context: context(s), parts };
  }));
  const asked = new Set(WEEKS.flatMap((week) => week.flatMap(([key, ...asks]) => asks.map((k) => `${key}|${k}`))));
  const r = rng(`${seed}:u`);
  const LEVEL = { stepsA: 1, stepsB: 1, large: 2, memA: 2, memB: 2, small: 3 };
  const unlimited = S.flatMap((s) => Object.keys(Q).filter((k) => !asked.has(`${s.key}|${k}`)).filter((k) => k !== 'small' || small(s, 'a') !== small(s, 'b'))
    .map((k) => ({ level: LEVEL[k], context: context(s), question: Q[k](s, r), moral: s.moral })));
  return { days, unlimited };
}

module.exports = { key: 'two-ways', concept: 'two-ways', weeks: 4, plan };
