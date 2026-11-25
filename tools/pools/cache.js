// Pool: cache effects. Memory arrives in lines of eight numbers, and the cache keeps the lines used
// most recently, so the order in which code touches its data decides how often it waits. Every count
// comes from running the code with lists that report each access to a simulated cache.
'use strict';

const MODEL = (lines) => `Memory arrives in lines of 8 numbers. The cache is empty at the start, holds ${lines} lines, and when it is full drops the line used longest ago. Each list starts on a new line. A fetch is a line brought in from memory.`;

const fn = (name, args, ...body) => [`def ${name}(${args}):`, ...body.map((l) => `    ${l}`)];
const C = {
  total: { title: 'Adds up a list of n numbers.', lines: fn('total', 'a, n', 't = 0.0', 'for i in range(n):', '    t = t + a[i]', 'return t') },
  everyEighth: { title: 'Adds up every eighth number of a list.', lines: fn('every_eighth', 'a, n', 't = 0.0', 'for i in range(0, n, 8):', '    t = t + a[i]', 'return t') },
  rows: { title: 'Adds up an n by n table, row by row. Each row is stored together.', lines: fn('by_rows', 'a, n', 't = 0.0', 'for i in range(n):', '    for j in range(n):', '        t = t + a[i * n + j]', 'return t'), square: 1 },
  cols: { title: 'Adds up an n by n table, column by column. Each row is stored together.', lines: fn('by_columns', 'a, n', 't = 0.0', 'for j in range(n):', '    for i in range(n):', '        t = t + a[i * n + j]', 'return t'), square: 1 },
  twice: { title: 'Goes through a list twice.', lines: fn('twice', 'a, n', 't = 0.0', 'for p in range(2):', '    for i in range(n):', '        t = t + a[i]', 'return t') },
  apart: { title: 'Adds up a list, then its squares.', lines: fn('apart', 'a, n', 't = 0.0', 's = 0.0', 'for i in range(n):', '    t = t + a[i]', 'for i in range(n):', '    x = a[i]', '    s = s + x * x', 'return t + s') },
  joined: { title: 'Adds up a list and its squares together.', lines: fn('joined', 'a, n', 't = 0.0', 's = 0.0', 'for i in range(n):', '    x = a[i]', '    t = t + x', '    s = s + x * x', 'return t + s') },
  fourPasses: { title: 'Goes through the whole list four times.', lines: fn('whole', 'a, n', 't = 0.0', 'for p in range(4):', '    for i in range(n):', '        t = t + a[i]', 'return t') },
  chunks: { title: 'Goes through each chunk of 80 four times.', lines: fn('in_chunks', 'a, n', 't = 0.0', 'for c in range(0, n, 80):', '    for p in range(4):', '        for i in range(c, c + 80):', '            t = t + a[i]', 'return t') },
  records: { title: 'Each record is 8 numbers side by side; adds up the first of each.', lines: fn('from_records', 'a, n', 't = 0.0', 'for i in range(n):', '    t = t + a[i * 8]', 'return t'), times: 8 },
  column: { title: 'The first numbers of all records are kept in a list of their own.', lines: fn('from_own_list', 'a, n', 't = 0.0', 'for i in range(n):', '    t = t + a[i]', 'return t') },
  backForth: { title: 'Goes through a list forward, then backward.', lines: fn('there_and_back', 'a, n', 't = 0.0', 'for i in range(n):', '    t = t + a[i]', 'for i in range(n):', '    t = t + a[n - 1 - i]', 'return t') },
  dot: { title: 'Multiplies two lists item by item.', lines: fn('dot', 'a, b, n', 't = 0.0', 'for i in range(n):', '    t = t + a[i] * b[i]', 'return t'), two: 1 },
  flip: { title: 'Copies an n by n table with its rows and columns swapped.', lines: fn('flipped', 'a, b, n', 'for i in range(n):', '    for j in range(n):', '        b[j * n + i] = a[i * n + j]'), square: 1, two: 1 },
  smooth: { title: 'Averages each item with its neighbors, into a second list.', lines: fn('smooth', 'a, b, n', 'for i in range(1, n - 1):', '    b[i] = (a[i - 1] + a[i] + a[i + 1]) / 3.0'), two: 1 },
  jumps: { title: 'Adds up a list in steps of 99, wrapping around.', lines: fn('in_jumps', 'a, n', 't = 0.0', 'for i in range(n):', '    t = t + a[(i * 99) % n]', 'return t') },
  mulIJK: { title: 'Multiplies two n by n tables.', lines: fn('version_a', 'a, b, n', 't = 0.0', 'for i in range(n):', '    for j in range(n):', '        for k in range(n):', '            t = t + a[i * n + k] * b[k * n + j]', 'return t'), square: 1, two: 1 },
  mulIKJ: { title: 'Multiplies two n by n tables.', lines: fn('version_b', 'a, b, n', 't = 0.0', 'for i in range(n):', '    for k in range(n):', '        for j in range(n):', '            t = t + a[i * n + k] * b[k * n + j]', 'return t'), square: 1, two: 1 },
};

function plan({ raw, harness, weeks }) {
  const fmt = (x) => x.toLocaleString('en-US');
  const cache = new Map();
  const run = (key, n, lines) => {
    const id = `${key}:${n}:${lines}`;
    if (!cache.has(id)) {
      const c = C[key];
      const len = c.square ? 'n * n' : c.times ? `n * ${c.times}` : 'n';
      const call = `${/def (\w+)\(/.exec(c.lines[0])[1]}(${c.two ? `make_list(range(${len})), make_list(range(${len}))` : `make_list(range(${len}))`}, n)`;
      cache.set(id, raw([{ key: id, code: harness(c.lines, call), sizes: [n, lines], measure: 'cache' }])[id]);
    }
    return cache.get(id);
  };
  const numbers = (right, others, unit) => {
    const all = [...new Set([right, ...others])].filter((v) => v > 0 && Number.isFinite(v)).map((v) => (Number.isInteger(v) ? v : Math.round(v * 10) / 10)).filter((v, i, l) => l.indexOf(v) === i).slice(0, 4).sort((a, b) => a - b);
    return { choices: all.map((v) => ({ label: `${fmt(v)}${unit}` })), answer: all.indexOf(Number.isInteger(right) ? right : Math.round(right * 10) / 10) };
  };
  const q = (prompt, c, explanation) => ({ label: 'Cache', kind: 'number', lens: 'cache', prompt, ...c, explanation });
  const pickOne = (options, i) => ({ choices: options.map((label) => ({ label })), answer: i });
  const said = (r) => `Run through the simulated cache: ${fmt(r.accesses)} accesses, ${fmt(r.fetches)} fetches.`;
  const one = (key, note) => ({ kind: 'code', title: C[key].title, lines: C[key].lines, note });
  const both = (a, b, title, note) => ({ kind: 'code', title, lines: ['# Version A', ...C[a].lines, '', '# Version B', ...C[b].lines], note });
  const at = (n, lines) => `n is ${n}. ${MODEL(lines)}`;

  const fetches = (key, n, lines, others, why) => {
    const r = run(key, n, lines);
    return q('How many fetches does it make?', numbers(r.fetches, others(r), ' fetches'), `${why} ${said(r)}`);
  };
  const compare = (a, b, n, lines, why) => {
    const [x, y] = [run(a, n, lines), run(b, n, lines)];
    return [
      q('Which version makes fewer fetches?', pickOne(['Version A', 'Version B', 'Both make the same number'], x.fetches < y.fetches ? 0 : y.fetches < x.fetches ? 1 : 2), `${why} Run through the simulated cache: A makes ${fmt(x.fetches)} fetches and B makes ${fmt(y.fetches)}.`),
      (() => {
        const ratio = Math.max(x.fetches, y.fetches) / Math.min(x.fetches, y.fetches);
        return q('About how many times as many does the other make?', numbers(ratio, [ratio / 2, ratio * 2, ratio + 1, ratio * 4], '×'), `${fmt(Math.max(x.fetches, y.fetches))} ÷ ${fmt(Math.min(x.fetches, y.fetches))} is about ${fmt(Math.round(ratio * 10) / 10)}.`);
      })(),
    ];
  };

  const D = [];
  const day = (level, context, parts, moral) => D.push({ level, context, parts: parts.map((p, i) => (i === parts.length - 1 ? { ...p, moral } : p)) });

  // ---- week 1
  day(1, one('total', at(800, 32)), [
    q('How many numbers does it read from the list?', numbers(run('total', 800, 32).accesses, [100, 400, 1600], ''), `One for each item. ${said(run('total', 800, 32))}`),
    fetches('total', 800, 32, () => [800, 400, 200, 25], 'A line brings in 8 neighbors at once, so one fetch serves 8 reads.')], 'Neighbors travel together. Use them together.');
  day(2, one('everyEighth', at(800, 32)), [
    fetches('everyEighth', 800, 32, () => [13, 25, 50, 800], 'Each number it reads is on a different line, so every read is a fetch.'),
    q('Compared with adding up all 800 numbers, how many fetches is that?', pickOne(['An eighth as many', 'Half as many', 'The same number', 'Eight times as many'], 2), `Adding up all 800 takes ${run('total', 800, 32).fetches} fetches, and this takes ${run('everyEighth', 800, 32).fetches}: every line is brought in either way.`)], 'Skipping the work does not skip the waiting.');
  day(3, one('twice', at(160, 32)), [
    fetches('twice', 160, 32, () => [40, 160, 10, 320], 'The list is 20 lines and the cache holds 32, so the second pass finds everything there.'),
    q('And with n = 800, with the same cache?', numbers(run('twice', 800, 32).fetches, [100, 132, 400, 1600], ' fetches'), `The list is 100 lines. By the time the second pass begins, its first lines are gone, so every line is fetched twice. ${said(run('twice', 800, 32))}`)], 'It fits or it does not: that is the cliff.');
  day(4, both('apart', 'joined', 'Adds up a list of n numbers and its squares.', at(800, 32)), compare('apart', 'joined', 800, 32, 'The list is larger than the cache, so a second loop brings every line in again.'), 'Do it all while the data is here.');
  day(5, both('rows', 'cols', 'Adds up an n by n table. Each row is stored together.', at(64, 16)), compare('rows', 'cols', 64, 16, 'Along a row, 8 neighbors share a line. Down a column of 64 rows, each line is dropped before it is used again.'), 'Walk along the rows you stored.');
  day(6, both('fourPasses', 'chunks', 'Goes over a list of n numbers four times.', at(800, 32)), compare('fourPasses', 'chunks', 800, 32, 'A chunk of 80 numbers is 10 lines and stays in the cache for all four passes. The whole list does not.'), 'Work in pieces that fit.');
  {
    const n = 40;
    const now = run('cols', n, 8);
    const swap = run('rows', n, 8);
    const bigger = run('cols', n, 16);
    day(7, one('cols', at(n, 8)), [
      fetches('cols', n, 8, () => [200, 400, 800, 100], 'Going down a column touches 40 different lines, and only 8 fit, so every read is a fetch.'),
      q('How many fetches would it make with the two loops swapped?', numbers(swap.fetches, [now.fetches, 400, 800, 100], ' fetches'), `Then 8 neighbors share each line. ${said(swap)}`),
      q('Which change helps more?', pickOne(['Swap the two loops', 'A cache twice as big', 'Both help equally'], swap.fetches < bigger.fetches ? 0 : swap.fetches > bigger.fetches ? 1 : 2), `Swapping the loops takes it from ${fmt(now.fetches)} fetches to ${fmt(swap.fetches)}. A cache of 16 lines leaves it at ${fmt(bigger.fetches)}: 40 lines still do not fit.`)], 'Change the order before you buy the hardware.');
  }

  // ---- week 2
  if (weeks > 1) {
    day(1, one('dot', at(800, 32)), [
      q('How many numbers does it read?', numbers(run('dot', 800, 32).accesses, [800, 200, 3200], ''), `Two for each step. ${said(run('dot', 800, 32))}`),
      fetches('dot', 800, 32, () => [100, 1600, 400, 800], 'Two lists of 100 lines each, and each line is fetched once.')], 'Two lists side by side are still two lists of neighbors.');
    day(2, both('records', 'column', 'Adds up the first number of each of n records of 8 numbers.', at(160, 32)), compare('records', 'column', 160, 32, 'From the records, each number wanted brings 7 that are not. In a list of its own, 8 wanted numbers share a line.'), 'Store together what is used together.');
    day(3, one('backForth', at(800, 32)), [
      fetches('backForth', 800, 32, () => [200, 100, 132, 232], 'The way back starts with the last 32 lines, which are still in the cache; the other 68 are fetched again.'),
      q('How many if it went forward both times instead?', numbers(run('twice', 800, 32).fetches, [run('backForth', 800, 32).fetches, 100, 400], ' fetches'), `Starting over at the front, nothing needed is still there. ${said(run('twice', 800, 32))}`)], 'What you used last is the cheapest to use next.');
    day(4, one('smooth', at(802, 32)), [
      q('How many numbers does it read and write?', numbers(run('smooth', 802, 32).accesses, [1600, 802, 2400, 1604], ''), `Three reads and one write for each of the 800 items in the middle. ${said(run('smooth', 802, 32))}`),
      fetches('smooth', 802, 32, (r) => [r.accesses / 4, r.fetches / 2, r.fetches * 2, r.accesses], 'The three reads are neighbors, so they share lines; only a new line in either list is a fetch.')], 'Reading a neighbor again is nearly free.');
    day(5, both('jumps', 'total', 'Adds up the same n numbers, in a different order.', at(800, 16)), compare('jumps', 'total', 800, 16, 'In jumps of 99, a line is dropped before its other numbers are wanted.'), 'The same work in another order is another speed.');
    {
      const small = run('flip', 32, 8);
      const large = run('flip', 32, 64);
      day(6, one('flip', at(32, 8)), [
        fetches('flip', 32, 8, (r) => [256, 1024, r.fetches / 2, 2048], 'Reading goes along rows, 8 to a line. Writing goes down columns, and 32 lines do not fit, so every write is a fetch.'),
        q('How many with a cache of 64 lines?', numbers(large.fetches, [small.fetches, 128, 512, 1024], ' fetches'), `Now the 32 lines being written stay until they are full, so each line of both tables is fetched once. ${said(large)}`)], 'Sometimes a bit more room changes everything.');
    }
    {
      const [a, b] = [run('mulIJK', 32, 16), run('mulIKJ', 32, 16)];
      const bigA = run('mulIJK', 32, 32);
      day(7, both('mulIJK', 'mulIKJ', 'Adds up the products needed to multiply two n by n tables.', at(32, 16)), [
        q('Which version makes fewer fetches?', pickOne(['Version A', 'Version B', 'Both make the same number'], a.fetches < b.fetches ? 0 : 1), `Version A goes down the columns of b in its inner loop; B goes along the rows. A makes ${fmt(a.fetches)} fetches and B makes ${fmt(b.fetches)}.`),
        q('About how many times as many does the other make?', numbers(a.fetches / b.fetches, [2, 16, 4, 32], '×'), `${fmt(a.fetches)} ÷ ${fmt(b.fetches)} is about ${fmt(Math.round((10 * a.fetches) / b.fetches) / 10)}.`),
        q('For version A, which change helps more?', pickOne(['Use version B’s loop order', 'A cache twice as big', 'Both help equally'], b.fetches < bigA.fetches ? 0 : b.fetches > bigA.fetches ? 1 : 2), `Version B's order makes ${fmt(b.fetches)} fetches. Version A with a cache of 32 lines makes ${fmt(bigA.fetches)}.`)], 'Three loops, six orders, very different waits.');
    }
  }

  const unlimited = [
    { level: 1, context: one('total', at(1600, 16)), question: fetches('total', 1600, 16, () => [1600, 100, 400, 800], 'A line serves 8 reads.'), moral: 'Neighbors travel together. Use them together.' },
    { level: 2, context: one('rows', at(48, 16)), question: fetches('rows', 48, 16, () => [2304, 576, 144, 48], 'Along a row, 8 neighbors share a line.'), moral: 'Walk along the rows you stored.' },
    { level: 2, context: one('column', at(400, 8)), question: fetches('column', 400, 8, () => [400, 100, 25, 200], 'Eight wanted numbers share each line.'), moral: 'Store together what is used together.' },
    { level: 3, context: one('fourPasses', at(128, 32)), question: fetches('fourPasses', 128, 32, () => [64, 128, 32, 512], 'The list is 16 lines and fits, so only the first pass fetches.'), moral: 'It fits or it does not: that is the cliff.' },
    { level: 3, context: one('backForth', at(400, 16)), question: fetches('backForth', 400, 16, () => [100, 50, 66, 150], 'The last 16 lines are still there for the way back.'), moral: 'What you used last is the cheapest to use next.' },
  ];
  for (const p of [...D.flatMap((x) => x.parts), ...unlimited.map((u) => u.question)]) if (p.answer < 0 || p.choices.length < 3 || new Set(p.choices.map((c) => c.label)).size !== p.choices.length) throw new Error(`cache: bad choices for “${p.prompt}”: ${p.choices.map((c) => c.label)}`);
  return { days: D, unlimited };
}

module.exports = { key: 'cache', concept: 'cache', weeks: 2, plan };
