// Pool: communication between machines. Messages cost a fixed time plus a time for each byte, so how
// data is split and how messages are grouped decide how far a job scales. Every answer comes from
// carrying out the exchange message by message under the stated costs.
'use strict';

const MODEL = (start, rate) => `Each message takes ${start} microseconds to start, plus 1 microsecond for every ${rate} bytes. A machine sends one message at a time, and messages between different pairs of machines can travel at once.`;
const tidy = (x) => (Math.round(x * 100) / 100).toLocaleString('en-US');

// ---------- the exchanges, carried out

const messageTime = (bytes, start, rate) => start + bytes / rate;
// One item at a time or grouped: the time to send `count` items of `size` bytes in groups.
function sendTime(count, size, group, start, rate) {
  let t = 0;
  for (let left = count; left > 0; left -= group) t += messageTime(Math.min(group, left) * size, start, rate);
  return t;
}
// Rounds until everyone has the news: by a chain (each tells the next) or doubling (all who know tell one more).
function rounds(machines, doubling) {
  const knows = new Set([0]);
  let r = 0;
  while (knows.size < machines) {
    r++;
    if (doubling) for (const m of [...knows]) if (knows.size < machines) knows.add(knows.size);
    if (!doubling) knows.add(knows.size);
  }
  return r;
}
// Cells on the edge of one machine's block that a neighbor needs, for an n by n grid cut into
// strips or squares; a middle machine, with neighbors on every side.
function edgeCells(n, machines, shape) {
  const side = Math.sqrt(machines);
  const own = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? null : shape === 'strips' ? Math.floor(x / (n / machines)) : Math.floor(x / (n / side)) * side + Math.floor(y / (n / side)));
  const sends = new Map();
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const me = own(x, y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const other = own(x + dx, y + dy);
      if (other !== null && other !== me) sends.set(me, (sends.get(me) ?? new Set()).add(`${x},${y}>${other}`));
    }
  }
  return Math.max(...[...sends.values()].map((s) => s.size));
}
// Everyone sends one message to everyone else.
function allToAll(machines) {
  let k = 0;
  for (let i = 0; i < machines; i++) for (let j = 0; j < machines; j++) if (i !== j) k++;
  return k;
}

function plan({ weeks }) {
  const q = (label, prompt, options, right, explanation) => ({ label, kind: 'number', lens: 'comm', prompt, choices: options.map((label_) => ({ label: label_ })), answer: options.indexOf(right), explanation });
  const numbers = (right, others, unit) => {
    const all = [...new Set([right, ...others])].filter((v) => v > 0).slice(0, 4).sort((a, b) => a - b).map((v) => `${tidy(v)}${unit}`);
    return [all, `${tidy(right)}${unit}`];
  };
  const program = (text) => ({ kind: 'program', text });

  const group = (p) => {
    const one = sendTime(p.count, p.size, 1, p.start, p.rate);
    const big = sendTime(p.count, p.size, p.count, p.start, p.rate);
    const [opts, right] = numbers(one, [big, one * 2, p.count * p.start], ' µs');
    const bytes = p.count * p.size;
    const answer = p.start * (p.count - 1);
    const [opts2, right2] = numbers(answer, [answer / 2, p.start, one, big], ' µs');
    return { context: program(`${p.what} sends ${p.count} values of ${p.size} bytes each to another machine. ${MODEL(p.start, p.rate)}`), moral: 'Pack before you post: the trip costs more than the cargo.',
      parts: [q('Messages', 'How long does it take to send them one value per message?', opts, right, `Each message takes ${p.start} + ${p.size} ÷ ${p.rate} = ${tidy(messageTime(p.size, p.start, p.rate))} µs, and there are ${p.count}: ${tidy(one)} µs.`),
        q('Messages', 'How much time is saved by sending all of them in one message?', opts2, right2, `One message of ${tidy(bytes)} bytes takes ${p.start} + ${tidy(bytes / p.rate)} = ${tidy(big)} µs. The bytes cost the same; ${p.count - 1} starts of ${p.start} µs are saved.`)] };
  };
  const spread = (p) => {
    const chain = rounds(p.machines, false);
    const dbl = rounds(p.machines, true);
    const [o1, r1] = numbers(chain, [dbl, p.machines / 2, p.machines * 2], ' rounds');
    const [o2, r2] = numbers(dbl, [chain, dbl * 2, dbl - 1, dbl + 2], ' rounds');
    return { context: program(`One of ${p.machines} machines has ${p.what} that all the others need. In each round, a machine that has it can send it to one other machine.`), moral: 'Let everyone who knows help tell the rest.',
      parts: [q('Spread', 'If only one machine sends in each round, passing it along a chain, how many rounds until all have it?', o1, r1, `Each round reaches one more machine: ${p.machines} − 1 = ${chain}.`),
        p.after ? (() => {
          const have = Math.min(p.machines, 2 ** p.after);
          const [o3, r3] = numbers(have, [p.after + 1, have * 2, p.after * 2], ' machines');
          return q('Spread', `If every machine that has it sends in each round, how many have it after ${p.after} rounds?`, o3, r3, `The number that have it doubles each round: ${Array.from({ length: p.after + 1 }, (_, i) => 2 ** i).join(', ')}.`);
        })() : q('Spread', 'If every machine that has it sends in each round, how many rounds?', o2, r2, `The number that have it doubles each round, so ${dbl} rounds reach ${2 ** dbl} machines, at least ${p.machines}.`)] };
  };
  const cut = (p) => {
    const strips = edgeCells(p.n, p.machines, 'strips');
    const squares = edgeCells(p.n, p.machines, 'squares');
    const [o1, r1] = numbers(strips, [squares, p.n, p.n * 4, strips / 4, p.n / 2], ' values');
    const options = ['Strips', 'Squares', 'Both send the same amount'];
    if (p.more) {
      const finer = edgeCells(p.n, p.machines * 4, 'squares');
      const [o2, r2] = numbers(squares, [strips, p.n, squares / 2, squares * 2], ' values');
      const opts = ['A quarter as many', 'Half as many', 'The same number', 'Twice as many'];
      const right = finer * 4 === squares ? opts[0] : finer * 2 === squares ? opts[1] : finer === squares ? opts[2] : opts[3];
      return { context: program(`A ${p.n} by ${p.n} grid is cut into ${p.machines} equal squares, one for each machine. In each step, a machine sends the values along its edges to its neighbors.`), moral: 'Smaller pieces mean more edge for every cell.',
        parts: [q('Edges', 'How many values does a machine in the middle send in each step?', o2, r2, `Its square is ${p.n / Math.sqrt(p.machines)} cells on a side, with a neighbor on each of four sides: ${squares}. (Counted cell by cell.)`),
          q('Edges', `With ${p.machines * 4} machines instead, how many values does a machine in the middle send?`, opts, right, `Counted cell by cell: ${finer}. Each square has a quarter of the cells but half the edge, so talking shrinks more slowly than work.`)] };
    }
    return { context: program(`A ${p.n} by ${p.n} grid is shared among ${p.machines} machines. In each step, a machine sends the values along its edges to its neighbors. It can be cut into ${p.machines} equal strips, or ${p.machines} equal squares.`), moral: 'Cut the work so that the edges are short.',
      parts: [q('Edges', 'Cut into strips, how many values does a machine in the middle send in each step?', o1, r1, `It has a neighbor on each of its two long sides, and sends ${p.n} values to each: ${strips}. (Counted cell by cell.)`),
        q('Edges', 'Which cut makes the busiest machine send less?', options, strips > squares ? 'Squares' : squares > strips ? 'Strips' : 'Both send the same amount', `Counted cell by cell: ${strips} values for strips and ${squares} for squares. Squares have shorter edges for the same number of cells.`)] };
  };
  const exchange = (p) => {
    const total = allToAll(p.machines);
    const twice = allToAll(p.machines * 2);
    const [o1, r1] = numbers(total, [p.machines * 2, p.machines ** 2, p.machines, total / 2], ' messages');
    const options = ['About twice as many', 'About four times as many', 'About eight times as many', 'The same number'];
    return { context: program(`${p.what}: every one of ${p.machines} machines sends one message to every other machine.`), moral: 'Everyone talking to everyone grows as the square.',
      parts: [q('Messages', 'How many messages is that in all?', o1, r1, `Each of ${p.machines} machines sends ${p.machines - 1}: ${total}.`),
        p.each ? q('Messages', `With ${p.machines * 2} machines instead, how many messages does one machine send?`, options, 'About twice as many', `${p.machines * 2 - 1} instead of ${p.machines - 1}. One machine's share doubles, while the total grows about four times.`) : q('Messages', `With ${p.machines * 2} machines instead, how many messages?`, options, 'About four times as many', `${p.machines * 2} × ${p.machines * 2 - 1} = ${twice}, which is ${tidy(twice / total)} times ${total}.`)] };
  };
  const scale = (p) => {
    const time = (m) => p.work / m + (m > 1 ? p.comm * m : 0);
    const sizes = [1, 2, 4, 8, 16, 32, 64];
    const best = sizes.reduce((a, b) => (time(b) < time(a) ? b : a));
    const [o1, r1] = numbers(time(p.ask), [p.work / p.ask, time(p.ask) * 2, time(p.ask) + p.comm, time(p.ask) / 2], ' seconds');
    const opts = [best / 2, best, best * 2, 64].filter((v, i, l) => v >= 1 && l.indexOf(v) === i).map((v) => `${v} machines`);
    return { context: program(`${p.what} takes ${p.work} seconds on one machine. On m machines the work is shared evenly, but talking to each other adds ${p.comm} ${p.comm === 1 ? 'second' : 'seconds'} for every machine.`), moral: 'Past some point, adding machines adds only conversation.',
      parts: [q('Scaling', `How long does it take on ${p.ask} machines?`, o1, r1, `${p.work} ÷ ${p.ask} = ${tidy(p.work / p.ask)} seconds of work, plus ${p.ask} × ${p.comm} = ${p.comm * p.ask} of talking: ${tidy(time(p.ask))}.`),
        q('Scaling', 'Which of these finishes soonest?', opts, `${best} machines`, `Seconds: ${opts.map((o) => parseInt(o, 10)).map((m) => `${m} machines ${tidy(time(m))}`).join(', ')}. More machines shorten the work and lengthen the talking.`)] };
  };
  const share = (p) => {
    const compute = p.cells / p.speed;
    const comm = messageTime(p.edge * 8, p.start, p.rate) * 2;
    const ratio = comm / (comm + compute);
    const options = ['The computing', 'The messages', 'Both take the same time'];
    const [o2, r2] = numbers(Math.round(100 * ratio), [Math.round(100 * (1 - ratio)), Math.round(50 * ratio), Math.min(95, Math.round(100 * ratio) + 15), 5], '%');
    return { context: program(`In each step a machine computes ${tidy(p.cells)} cells, ${p.speed} cells per microsecond, then sends ${p.edge} values of 8 bytes to each of two neighbors, one after the other. ${MODEL(p.start, p.rate)}`), moral: 'Measure the talking before blaming the computing.',
      parts: [q('Cost', 'Which takes longer in each step?', options, compute > comm ? options[0] : comm > compute ? options[1] : options[2], `Computing: ${tidy(p.cells)} ÷ ${p.speed} = ${tidy(compute)} µs. Messages: 2 × (${p.start} + ${p.edge * 8} ÷ ${p.rate}) = ${tidy(comm)} µs.`),
        q('Cost', 'About what share of each step is spent on messages?', o2, r2, `${tidy(comm)} ÷ (${tidy(comm)} + ${tidy(compute)}) is about ${Math.round(100 * ratio)}%.`)] };
  };
  const capstone = (p) => {
    const each = sendTime(p.count, 8, 1, p.start, p.rate);
    const grouped = sendTime(p.count, 8, p.count, p.start, p.rate);
    const [o1, r1] = numbers(each, [grouped, each / 2, each * 2, p.count * p.start], ' µs');
    const [o2, r2] = numbers(grouped, [each, grouped * 2, p.start, grouped + p.start * 2], ' µs');
    const fast = sendTime(p.count, 8, 1, p.start, p.rate * 2);
    const gain = [each / grouped, each / fast];
    const options = ['Group them into one message', 'A network that moves bytes twice as fast', 'Both help equally'];
    return { context: program(`${p.what} sends ${p.count} values of 8 bytes to a neighbor in every step. ${MODEL(p.start, p.rate)}`), moral: p.moral ?? 'Change how you talk before you buy a faster line.',
      parts: [q('Messages', 'How long does it take with one value per message?', o1, r1, `${p.count} × (${p.start} + 8 ÷ ${p.rate}) = ${tidy(each)} µs.`),
        q('Messages', 'How long does it take with all the values in one message?', o2, r2, `${p.start} + ${p.count * 8} ÷ ${p.rate} = ${tidy(grouped)} µs.`),
        q('Cost', 'It sends one value per message now. Which change helps more?', options, gain[0] > gain[1] ? options[0] : gain[1] > gain[0] ? options[1] : options[2], `Grouping makes it ${tidy(gain[0])} times as fast; the faster network, ${tidy(gain[1])} times. ${gain[0] > gain[1] ? 'The time to start each message dominates.' : 'Most of the time goes to the bytes themselves.'}`)] };
  };

  const DAYS = [
    [1, group({ what: 'A weather model', count: 50, size: 8, start: 10, rate: 8 })], [2, spread({ machines: 16, what: 'a settings file' })], [3, cut({ n: 64, machines: 16 })], [4, exchange({ what: 'A sorting step', machines: 10 })], [5, scale({ what: 'A climate run', work: 128, comm: 1, ask: 16 })], [6, share({ cells: 2000, speed: 100, edge: 100, start: 20, rate: 100 })], [7, capstone({ what: 'A simulation', count: 200, start: 5, rate: 16 })],
    [1, group({ what: 'A sensor network', count: 120, size: 16, start: 4, rate: 16 })], [2, spread({ machines: 50, what: 'a new password list', after: 5 })], [3, cut({ n: 96, machines: 16, more: true })], [4, exchange({ what: 'A search index update', machines: 25, each: true })], [5, scale({ what: 'A genome search', work: 64, comm: 4, ask: 8 })], [6, share({ cells: 90000, speed: 300, edge: 300, start: 10, rate: 80 })], [7, capstone({ what: 'A flood model', count: 64, start: 1, rate: 2, moral: 'Know whether you pay for the trips or for the cargo.' })],
  ];
  const make = ([level, d]) => ({ level, context: d.context, parts: d.parts.map((p, i) => (i === d.parts.length - 1 ? { ...p, moral: d.moral } : p)) });
  const days = DAYS.slice(0, weeks * 7).map(make);
  const extra = [
    [1, group({ what: 'A game server', count: 30, size: 32, start: 6, rate: 8 })], [1, spread({ machines: 100, what: 'a software update' })], [2, cut({ n: 60, machines: 9 })],
    [2, exchange({ what: 'A vote count', machines: 40 })], [3, scale({ what: 'A traffic model', work: 256, comm: 4, ask: 16 })], [3, share({ cells: 500, speed: 50, edge: 50, start: 5, rate: 40 })],
  ];
  const unlimited = extra.map(([level, d], i) => ({ level, context: d.context, question: d.parts[i % 2], moral: d.moral }));
  for (const d of [...days.flatMap((x) => x.parts), ...unlimited.map((u) => u.question)]) if (d.answer < 0 || new Set(d.choices.map((c) => c.label)).size !== d.choices.length || d.choices.length < 3) throw new Error(`communication: bad choices for “${d.prompt}”: ${d.choices.map((c) => c.label)}`);
  return { days, unlimited };
}

module.exports = { key: 'communication', concept: 'communication', weeks: 2, plan };
