'use strict';
// Every claim in the bank was measured. These tests re-measure known code to check the
// measurement itself, rebuild the bank to check the committed file, and check the published site.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const Fables = require('../fables-core/fables.js');
const { build, measureAll, harness, withoutMeasuredCounts, sharedUpdates } = require('../tools/build-bank.js');
const { buildSite, loadBank } = require('../tools/build-site.js');

const { POOLS } = require('../tools/pools/index.js');
// A version is metadata, not content: pins of published puzzles leave it out.
const unversioned = (list) => list.map(({ puzzleVersion, ...p }) => p);
const committed = loadBank();

test('the measurement classifies known code correctly', () => {
  const cases = [
    ['1', 'def f(items):\n    return items[0]', 'f(make_list(range(n)))'],
    ['log n', 'def f(n):\n    s = 0\n    while n > 1:\n        n //= 2\n        s += 1\n    return s', 'f(n)'],
    ['n', 'def f(items):\n    t = 0\n    for x in items:\n        t += x\n    return t', 'f(make_list(range(n)))'],
    ['n log n', 'def f(items):\n    t = 0\n    for x in items:\n        k = len(items)\n        while k > 1:\n            k //= 2\n            t += 1\n    return t', 'f(make_list(range(n)))'],
    ['n^2', 'def f(items):\n    seen = make_list()\n    for x in items:\n        if x not in seen:\n            seen.append(x)\n    return seen', 'f(make_list(range(n)))'],
    ['2^n', 'def f(n):\n    if n < 2:\n        return n\n    return f(n - 1) + f(n - 2)', 'f(n)'],
  ];
  const jobs = cases.map(([cls, code, call], i) => ({ key: `c${i}`, code: harness(code.split('\n'), call), measure: 'ops',
    sizes: cls === '2^n' ? [12, 14, 16, 18, 20] : cls === 'n^2' ? [32, 64, 128, 256, 512] : [64, 128, 256, 512, 1024] }));
  const out = measureAll(jobs);
  cases.forEach(([cls], i) => assert.equal(out[`c${i}`].class, cls, cases[i][1]));
});

test('the order check tells independent iterations from a chain', () => {
  const indep = harness(['def f(n):', '    out = [0] * n', '    for i in ORDER(range(n)):', '        out[i] = i * i', '    return out'], 'f(n)');
  const chain = harness(['def f(n):', '    out = [1] * n', '    for i in ORDER(range(1, n)):', '        out[i] = out[i - 1] + i', '    return out'], 'f(n)');
  const out = measureAll([{ key: 'a', code: indep, sizes: [200], measure: 'order' }, { key: 'b', code: chain, sizes: [200], measure: 'order' }]);
  assert.deepEqual([out.a.same, out.b.same], [true, false]);
});

// Exact step and byte counts can differ slightly between Python versions (the Mac and GitHub's
// runner), so the numbers quoted in "Measured:" sentences are set aside; every growth class,
// answer, choice and puzzle must still match exactly, and the build itself fails if any
// measured class disagrees with its claim.
const withoutCounts = withoutMeasuredCounts;

// Everything published in the first edition must stay exactly as it was, IDs and numbers included.
// A deliberate correction (such as issue #24's clarity passes or issue #30's prefix-sum notes) re-pins it; a new pool never may.
test('adding pools never changes a puzzle that already exists', () => {
  const v1 = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'bank-v1.json'), 'utf8'));
  assert.deepEqual(unversioned(committed.daily.slice(0, v1.daily.length)), v1.daily);
  assert.deepEqual(unversioned(committed.unlimited.slice(0, v1.unlimited.length)), v1.unlimited);
  // bank-v2 pins every pool through grids, before the searching and sorting pool was added.
  const v2 = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'bank-v2.json'), 'utf8'));
  assert.deepEqual(withoutCounts(unversioned(committed.daily.slice(0, v2.daily.length))), withoutCounts(v2.daily));
  assert.deepEqual(withoutCounts(unversioned(committed.unlimited.slice(0, v2.unlimited.length))), withoutCounts(v2.unlimited));
});

test("Python's own sort counts its comparisons, so sorted() measures as n log n", () => {
  const code = harness(['def f(a):', '    return sorted(a)'], 'f(make_list(scrambled(n)))');
  const out = measureAll([{ key: 's', code, sizes: [64, 128, 256, 512, 1024], measure: 'ops' }, { key: 'r', code: harness(['def g(a):', '    return a[0]'], 'g(make_list([7, 3]))'), sizes: [0], measure: 'result' }]);
  assert.equal(out.s.class, 'n log n');
  assert.equal(out.r.result, '7');
});

test('a pool adds whole weeks and never asks the same question twice', () => {
  for (const pool of POOLS) {
    assert.equal(committed.daily.filter((d) => d.pool === pool.key).length, pool.weeks * 7, pool.key);
    const asked = [...committed.daily.filter((d) => d.pool === pool.key).flatMap((d) => d.parts), ...committed.unlimited.filter((q) => q.pool === pool.key)]
      .map((q) => JSON.stringify([q.prompt, q.context, q.choices.map((c) => c.label).sort()]));
    assert.equal(new Set(asked).size, asked.length, pool.key);
  }
});

test('data movement is counted: reads, writes and arithmetic for each pass', () => {
  const out = measureAll([{ key: 'triad', code: harness(['def f(a, b, c, n):', '    for i in range(n):', '        c[i] = a[i] + 3.0 * b[i]'], 'f(make_list(range(n)), make_list(range(n)), make_list(range(n)), n)'), sizes: [32, 96], measure: 'data' }]);
  assert.deepEqual([out.triad.reads, out.triad.writes, out.triad.steps], [2, 1, 2]);
});

test('the committed bank is what the builder makes', () => {
  assert.deepEqual(withoutCounts(committed), withoutCounts(JSON.parse(JSON.stringify(build()))));
});

test('the bank passes the core checks, with a climbing week and a Sunday capstone', () => {
  assert.deepEqual(Fables.validateBank(committed), { ok: true, errors: [] });
  assert.equal(committed.daily.length, 28 + 7 * POOLS.reduce((n, p) => n + p.weeks, 0));
  assert.ok(committed.unlimited.length >= 60);
  for (const day of committed.daily) {
    assert.ok(day.parts.length >= 2 && day.parts.length <= 3, day.id);
    assert.ok(day.parts.at(-1).moral, `${day.id} has no moral`);
  }
});

test('every question is well formed', () => {
  const all = [...committed.daily.flatMap((d) => d.parts), ...committed.unlimited];
  for (const q of all) {
    assert.ok(q.prompt && q.explanation, q.id);
    if (q.kind === 'culprit') assert.ok(q.context.lines[q.answer].trim(), `${q.id} points at a blank line`);
    else if (q.kind === 'order') {
      assert.deepEqual([...q.answer].sort(), [0, 1, 2], q.id);
      assert.notDeepEqual(q.answer, [0, 1, 2], `${q.id} is shown already in order`);
    }
    else assert.ok(Number.isInteger(q.answer) && q.answer < q.choices.length, q.id);
    if (q.choices) assert.equal(new Set(q.choices.map((c) => c.label ?? c.title)).size, q.choices.length, `${q.id} has duplicate choices`);
  }
});

test('every question about n says what n is', () => {
  for (const q of [...committed.daily.flatMap((d) => d.parts), ...committed.unlimited]) {
    if (!/\bn\b/.test(q.prompt)) continue;
    if (q.context.kind === 'code') assert.match(q.context.title, /\bn\b/, q.id);
    if (q.context.kind === 'snippets') for (const c of q.choices) assert.match(c.title, /\bn\b/, q.id);
  }
});

test('splitting a loop with a shared total or list says the parts are combined at the end', () => {
  assert.deepEqual(sharedUpdates(['def f(items):', '    count = 0', '    for a in items:', '        for b in items:', '            count += 1', '    return count'], 2), [{ name: 'count', how: 'sum' }]);
  assert.deepEqual(sharedUpdates(['def f(a, n):', '    t = 0.0', '    for i in range(n):', '        t = t + a[i]', '    return t'], 2), [{ name: 't', how: 'sum' }]);
  assert.deepEqual(sharedUpdates(['def f(a, b, n):', '    for i in range(n):', '        b[i] = 2 * a[i]'], 1), []);
  for (const q of [...committed.daily.flatMap((d) => d.parts), ...committed.unlimited]) {
    if (q.kind !== 'speedup' || !/do not depend on each other/.test(q.explanation)) continue;
    if (sharedUpdates(q.context.lines, q.highlight).length) {
      assert.match(q.prompt, /at the end/, q.id);
      assert.match(q.explanation, /a race/, q.id);
    }
  }
});

test('every code puzzle says what its input holds, and memory questions leave the input out', () => {
  const { describeInput } = require('../tools/build-bank.js');
  assert.equal(describeInput('f(make_list(range(n)))', ['def f(items):']), 'Input: items is a list of the n whole numbers 0, 1, …, n − 1.');
  assert.equal(describeInput('f(n)', ['def f(n):']), null);
  for (const q of [...committed.daily.flatMap((d) => d.parts), ...committed.unlimited]) {
    assert.ok(!('call' in (q.context ?? {})), `${q.id} leaks its call`);
    if (q.lens === 'memory' && q.kind === 'curve') assert.match(q.prompt, /not counting its input/, q.id);
  }
  const d4 = committed.daily.find((d) => d.id === 'sf-d-0004');
  assert.match(d4.parts[0].context.title, /Input: items is a list of the n whole numbers 0, 1, …, n − 1\./);
});

test('bytes-for-each-step questions show where the bytes and steps come from (issue #43)', () => {
  const asked = [...committed.daily.flatMap((d) => d.parts), ...committed.unlimited].filter((q) => /How many bytes does it move for each arithmetic step/.test(q.prompt));
  assert.ok(asked.length);
  for (const q of asked) {
    assert.match(q.prompt, /\(\+, −, ×, ÷\)/, q.id);
    assert.match(q.explanation, /^Each pass reads \w+\[.+ list items? × 8 bytes = \d+ bytes\./, q.id);
    assert.match(q.explanation, /The arithmetic is \d .+: \d steps?/, q.id);
  }
  const cubic = committed.daily.find((d) => d.id === 'sf-d-0032').parts[1];
  assert.match(cubic.explanation, /reads a\[i\] and writes b\[i\]: 2 list items/);
  assert.match(cubic.explanation, /x is a plain variable/);
  assert.match(cubic.explanation, /3 multiplications and 3 additions: 6 steps/);
});

test('no scenario appears twice in the same week', () => {
  for (let w = 0; w < committed.daily.length / 7; w++) {
    const titles = committed.daily.slice(w * 7, w * 7 + 7).map((d) => d.parts[0].context).filter((c) => c.kind === 'code').map((c) => c.lines.slice(1).join('\n'));
    assert.equal(new Set(titles).size, titles.length, `week ${w + 1}`);
  }
});

test('the published site holds only daily puzzles through today', () => {
  const out = mkdtempSync(join(tmpdir(), 'scalefables-'));
  try {
    const tenth = Fables.addDays(committed.firstDay, 9);
    const r = buildSite(tenth, out);
    assert.equal(r.daily, 10);
    assert.ok(readFileSync(join(out, 'index.html'), 'utf8').includes('ScaleFables'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the vendored core matches its VERSION', () => {
  assert.equal(Fables.VERSION, readFileSync(join(__dirname, '..', 'fables-core', 'VERSION'), 'utf8').trim());
});
