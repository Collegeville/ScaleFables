// ScaleFables: how does it grow, and how does it speed up? Built on FablesCore: this file supplies
// the settings, the drawing of each question (code, task diagrams, curves) and the checker.

(function () {
  const SVG = 'http://www.w3.org/2000/svg';
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else if (k === 'disabled') node.disabled = true;
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null && c !== false) node.append(c);
    return node;
  }

  function svg(tag, attrs, ...children) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    for (const c of children.flat()) if (c) node.append(c);
    return node;
  }

  // ---------- small pictures

  const GROWTH = {
    1: () => 1,
    'log n': (n) => Math.log2(n + 1),
    n: (n) => n,
    'n log n': (n) => n * Math.log2(n + 1),
    'n^2': (n) => n * n,
    'n^3': (n) => n ** 3,
    '2^n': (n) => 2 ** n,
  };

  // A curve in a small box. `points` are [x, y] with x and y from 0 to 1.
  function curveBox(points, { dashed = null, label } = {}) {
    const W = 96;
    const H = 56;
    const pad = 6;
    const toXY = ([x, y]) => `${(pad + x * (W - 2 * pad)).toFixed(1)},${(H - pad - y * (H - 2 * pad)).toFixed(1)}`;
    return svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'sf-curve', role: 'img', 'aria-label': label },
      svg('line', { x1: pad, y1: H - pad, x2: W - pad, y2: H - pad, class: 'sf-axis' }),
      svg('line', { x1: pad, y1: pad, x2: pad, y2: H - pad, class: 'sf-axis' }),
      dashed != null && svg('line', { x1: pad, y1: H - pad - dashed * (H - 2 * pad), x2: W - pad, y2: H - pad - dashed * (H - 2 * pad), class: 'sf-limit' }),
      svg('polyline', { points: points.map(toXY).join(' '), class: 'sf-line' }));
  }

  // Growth: the same n range for every class, scaled so the fastest still fits; slower classes
  // stay low, exactly as they would on a shared chart.
  function growthPicture(cls) {
    const N = 16;
    const xs = Array.from({ length: 33 }, (_, i) => (i / 32) * N);
    const top = Math.max(...xs.map((x) => GROWTH[cls](x)));
    // A constant is drawn as a low flat line; growing classes are scaled to fill the box.
    const points = cls === '1' ? xs.map((x) => [x / N, 0.18]) : xs.map((x) => [x / N, GROWTH[cls](x) / (top || 1)]);
    return curveBox(points, { label: `A curve shaped like ${cls}` });
  }

  const speedupAt = (shape, p) => (shape === 'linear' ? p : shape === 'flat' ? 1 : 1 / (0.2 + 0.8 / p));
  function speedupPicture(shape) {
    const ps = Array.from({ length: 33 }, (_, i) => 1 + (i / 32) * 15);
    return curveBox(ps.map((p) => [(p - 1) / 15, speedupAt(shape, p) / 16]), { label: `Speedup shape: ${shape}` });
  }

  function amdahlPicture(limit, top) {
    const f = 1 / limit;
    const ps = Array.from({ length: 65 }, (_, i) => 1 + i * (63 / 64));
    return curveBox(ps.map((p) => [(p - 1) / 63, (1 / (f + (1 - f) / p)) / top]), { dashed: Math.min(1, limit / top), label: `Speedup levelling off near ${limit} times` });
  }

  // ---------- the context each question is about

  function codeBlock(lines, { highlight = null, play = null, puzzle = null } = {}) {
    if (play) {
      // Tap-the-line: every non-blank line is a button.
      return el('ol', { class: 'cf-lines', 'aria-label': 'The code, one button per line' }, lines.map((text, i) => {
        if (!text.trim()) return el('li', { 'aria-hidden': 'true' }, el('span', { class: 'cf-line blank' }, ' '));
        const tried = play.answers.includes(i);
        const reveal = play.done && i === puzzle.answer;
        return el('li', {}, el('button', {
          type: 'button',
          class: `cf-line${reveal ? ' is-answer' : tried ? ' tried' : ''}`,
          disabled: play.done || tried,
          'aria-label': `Line ${i + 1}: ${text.trim()}${reveal ? ', the answer' : tried ? ', already tried' : ''}`,
          onclick: () => play.submit(i),
        }, text));
      }));
    }
    // tabindex lets keyboard users scroll a long line sideways.
    return el('ol', { class: 'cf-lines static', 'aria-label': 'The code', tabindex: '0' }, lines.map((text, i) => el('li', {}, el('span', { class: `cf-line${i === highlight ? ' sf-hl' : ''}` }, text || ' '))));
  }

  function diagramPicture(context, { reveal = null } = {}) {
    const W = 320;
    const colW = W / context.layers.length;
    const rowH = 46;
    const H = Math.max(...context.layers.map((l) => l.length)) * rowH + 8;
    const pos = {};
    context.layers.forEach((layer, c) => layer.forEach((id, r) => {
      const offset = (H - layer.length * rowH) / 2;
      pos[id] = { x: c * colW + colW / 2, y: offset + r * rowH + rowH / 2 };
    }));
    const byId = Object.fromEntries(context.tasks.map((t) => [t.id, t]));
    const arrows = context.tasks.flatMap((t) => t.after.map((p) => svg('line', {
      x1: pos[p].x + 22, y1: pos[p].y, x2: pos[t.id].x - 24, y2: pos[t.id].y, class: 'sf-arrow', 'marker-end': 'url(#sf-head)',
    })));
    const boxes = context.tasks.map((t) => svg('g', { class: `sf-task${reveal === t.id ? ' is-answer' : ''}` },
      svg('rect', { x: pos[t.id].x - 22, y: pos[t.id].y - 16, width: 44, height: 32, rx: 6 }),
      svg('text', { x: pos[t.id].x, y: pos[t.id].y + 5, 'text-anchor': 'middle' }, document.createTextNode(`${t.id} ${t.time}`))));
    const describe = context.tasks.map((t) => `${t.id} takes ${t.time}${t.after.length ? ` and waits for ${t.after.join(' and ')}` : ''}`).join('; ');
    return el('figure', { class: 'sf-diagram' },
      svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Task diagram: ${describe}.` },
        svg('defs', {}, svg('marker', { id: 'sf-head', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 6, markerHeight: 6, orient: 'auto' }, svg('path', { d: 'M0,0 L8,4 L0,8 z', class: 'sf-head' }))),
        arrows, boxes),
      el('figcaption', {}, 'Each box is a task and its time. An arrow means the task on the right must wait for the one on the left. '
        + 'Each task runs on one processor and always takes its time: it cannot be split up, so extra processors help only by running tasks that do not wait on each other at the same time.'),
      el('p', { class: 'sf-tasklist' }, `${describe}.`));
  }

  function contextFor(puzzle, play) {
    const c = puzzle.context;
    const note = c.note ? [el('p', { class: 'sf-program' }, c.note)] : [];
    if (c.kind === 'data-note') return note;
    if (c.kind === 'code') {
      return [...note, el('p', { class: 'sf-title' }, c.title), puzzle.kind === 'culprit' ? codeBlock(c.lines, { play, puzzle }) : codeBlock(c.lines, { highlight: puzzle.highlight ?? null })];
    }
    if (c.kind === 'diagram') return [diagramPicture(c, { reveal: play.done && puzzle.kind === 'critical' ? puzzle.choices[puzzle.answer].task : null })];
    if (c.kind === 'program') return [el('p', { class: 'sf-program' }, c.text)];
    return [];
  }

  // ---------- the choices

  function choiceButton(i, puzzle, play, content, label) {
    const tried = play.answers.includes(i);
    const reveal = play.done && i === puzzle.answer;
    return el('li', {}, el('button', {
      type: 'button',
      class: `cf-option sf-option${reveal ? ' is-answer' : tried ? ' tried' : ''}`,
      disabled: play.done || tried,
      'aria-label': `${label}${reveal ? ', the answer' : tried ? ', already tried' : ''}`,
      onclick: () => play.submit(i),
    }, content));
  }

  function choicesFor(puzzle, play) {
    const k = puzzle.kind;
    if (k === 'culprit') return null;
    if (k === 'order') return orderChoices(puzzle, play);
    const top = k === 'amdahl' ? Math.max(...puzzle.choices.map((c) => c.limit)) * 1.15 : 1;
    const items = puzzle.choices.map((c, i) => {
      let picture = null;
      if (k === 'curve') picture = growthPicture(c.cls);
      if (k === 'speedup') picture = speedupPicture(c.shape);
      if (k === 'amdahl') picture = amdahlPicture(c.limit, top);
      const content = [picture, el('span', { class: 'sf-choice-label' }, c.label), c.lines ? el('pre', { class: 'sf-choice-code' }, c.lines.join('\n')) : null];
      return choiceButton(i, puzzle, play, content, c.label);
    });
    return el('ul', { class: `cf-options sf-choices${['curve', 'speedup', 'amdahl'].includes(k) ? ' sf-grid' : ''}`, 'aria-label': 'Choices' }, items);
  }

  // Order them: tap the snippets in order; the order is checked once all are placed.
  function orderChoices(puzzle, play) {
    const picked = [];
    const wrap = el('div', { class: 'sf-order' });
    const draw = () => {
      wrap.replaceChildren(
        el('ol', { class: 'sf-order-list' }, puzzle.choices.map((c, i) => {
          const place = picked.indexOf(i);
          const solvedPlace = play.done ? puzzle.answer.indexOf(i) : -1;
          return el('li', {}, el('button', {
            type: 'button',
            class: `sf-snippet${place >= 0 ? ' placed' : ''}${play.done ? ' done' : ''}`,
            disabled: play.done || place >= 0,
            'aria-label': `${c.title}${place >= 0 ? `, placed ${place + 1}` : ''}${play.done ? `, belongs ${solvedPlace + 1}` : ''}`,
            onclick: () => {
              picked.push(i);
              if (picked.length === puzzle.choices.length) play.submit([...picked]);
              else draw();
            },
          },
          el('span', { class: 'sf-place' }, play.done ? String(solvedPlace + 1) : place >= 0 ? String(place + 1) : '·'),
          el('span', { class: 'sf-snippet-body' }, el('span', { class: 'sf-title' }, c.title), el('pre', {}, c.lines.join('\n')))));
        })),
        !play.done && picked.length > 0 && el('button', {
          type: 'button',
          class: 'fables-button secondary',
          onclick: () => {
            picked.length = 0;
            draw();
          },
        }, 'Start over'));
    };
    draw();
    return wrap;
  }

  Fables.start({
    game: {
      id: 'scalefables',
      name: 'ScaleFables',
      tagline: 'How does it grow, and how does it speed up?',
      icon: 'icons/icon.svg',
      color: '#9a3412',
      colorDark: '#fdba74',
      year: 2026,
      maxAttempts: 2,
      url: 'https://collegeville.github.io/ScaleFables/',
      feedbackUrl: 'https://github.com/Collegeville/ScaleFables/issues/new?title=Puzzle%20{id}%20({serial})', // problem reports, from every puzzle
      version: window.SCALEFABLES_BANK.version, // stamped by the publish; none when opened from disk
      conceptLabels: {
        growth: 'Growth rates (Big-O)',
        hidden: 'Hidden costs',
        redundant: 'Redundant work',
        space: 'Memory growth',
        speedup: 'Speedup limits',
        workspan: 'Work and span',
        data: 'Data movement',
        lenses: 'All three lenses',
        communication: 'Between machines',
        cache: 'Cache effects',
        'two-ways': 'Two ways to do it',
        grids: 'Grids',
        sorting: 'Searching and sorting',
      },
      help: `
        <h2>How to play</h2>
        <p>Each day brings one piece of code, a diagram of tasks, or a short description of a program, and two or three questions about it, answered in turn:</p>
        <ul>
          <li><strong>Big-O:</strong> as the input size n grows, how do the steps grow? Constant, logarithmic, linear, n log n, quadratic, or worse.</li>
          <li><strong>Memory:</strong> how does the memory it needs grow?</li>
          <li><strong>Data:</strong> how many bytes does it move for each bit of arithmetic, and when do more cores stop helping because memory cannot keep up?</li>
          <li><strong>Speedup:</strong> what would more processors do: keep speeding it up, help and then level off, or not help at all?</li>
        </ul>
        <p>In a diagram of tasks, each task runs on one processor and always takes the time shown. A task cannot be split, so more processors help only by running tasks that do not wait on each other at the same time.</p>
        <p>Every answer is tap only, and you get two tries. Every growth rate was measured by running the code at several sizes, so the answers are checked, not asserted.</p>
        <p>ScaleFables is part of the Fables family of games, which keep people sharp at the skills AI now does quickly, so they can still judge its work.</p>`,
      about: `
        <h2>Why these puzzles</h2>
        <p>ScaleFables is a daily puzzle about how software grows. Each day brings a piece of code, a diagram of tasks or a short description of a program, with questions about its steps, its memory, the data it moves, and what more processors would do.</p>
        <h2>Why now</h2>
        <p>AI can produce code that works on a small example and collapses on real data. Whether a program scales doesn't show in a single run. It takes an instinct for growth rates, hidden costs and the limits of parallel hardware, which lets you ask the right questions about any code, whoever or whatever wrote it.</p>
        <p>Small inputs flatter every program.</p>
        <h2>What you'll learn</h2>
        <ol>
          <li><strong>Growth rates:</strong> how the steps grow as the input grows, and why a loop inside a loop is n squared until proven otherwise.</li>
          <li><strong>Hidden costs:</strong> the line that looks cheap but repeats work on every pass.</li>
          <li><strong>Memory and data movement:</strong> what a program holds, and how much data it moves for each step of arithmetic.</li>
          <li><strong>Parallel limits:</strong> work that depends on other work, the longest chain of waiting, and the part that can't be split (Amdahl's law).</li>
          <li><strong>Real machines:</strong> caches, memory speed, and the cost of messages between machines.</li>
        </ol>`,
    },

    bank: window.SCALEFABLES_BANK,
    // Skills in Stats: a daily puzzle's kind is its day's concept, named like Unlimited's.
    conceptOf: (p, day) => p.concept ?? day?.concepts?.[0] ?? null,

    render(puzzle, area, play) {
      area.append(...contextFor(puzzle, play), el('p', { class: 'sf-prompt' }, puzzle.prompt), ...[choicesFor(puzzle, play)].filter(Boolean));
    },

    check(puzzle, answer) {
      if (puzzle.kind === 'order') {
        const right = answer.filter((v, i) => v === puzzle.answer[i]).length;
        if (right === answer.length) return { correct: true, mark: 'hit' };
        return { correct: false, mark: right > 0 ? 'near' : 'miss' };
      }
      if (answer === puzzle.answer) return { correct: true, mark: 'hit' };
      return { correct: false, mark: puzzle.kind === 'culprit' && Math.abs(answer - puzzle.answer) === 1 ? 'near' : 'miss' };
    },
  });
})();
