// ScaleFables scenarios: small Python functions, each with what it claims about how it scales.
// The builder (tools/build-bank.js) measures every claim with tools/measure.py and drops any
// scenario whose measurement disagrees, so nothing here is taken on trust.
//
//   lines     the code the player reads (a function, then nothing else)
//   call      the expression work(n) runs, building inputs with make_list(...)
//   compute   claimed growth of steps: '1', 'log n', 'n', 'n log n', 'n^2', 'n^3', '2^n'
//   memory    claimed growth of peak memory, or null if no memory question is asked
//   culprit   { line, fixLines, fixed } the line that makes it slow, and a fix whose growth
//             (`fixed`) must measure lower
//   parallel  { line, kind } the main loop: 'independent' (iterations could run in any order, on
//             separate processors) or 'chain' (each iteration needs the one before)
//   sizes     input sizes to measure at (defaults by class)
//
// concept: growth, hidden, redundant, space. level: 1 to 3.

'use strict';

const S = [];
const add = (s) => S.push(s);
const L = (...ls) => ls;

// ---------------------------------------------------------------- growth rates

// Further reading for loops that are chains as written but can be rebuilt as a parallel prefix sum (issue #30).
const SCAN = { text: 'Prefix sum (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Prefix_sum' };

add({
  key: 'sum-all', concept: 'growth', level: 1,
  make: (r) => {
    const name = r.pick(['total_sales', 'sum_scores', 'add_up']);
    return {
      title: `${name} adds up a list of n numbers.`,
      lines: L(`def ${name}(values):`, '    total = 0', '    for v in values:', '        total += v', '    return total'),
      call: `${name}(make_list(range(n)))`, compute: 'n', memory: '1',
      parallel: { line: 2, kind: 'independent' },
      why: { compute: 'One pass over the list: twice the numbers, twice the steps.', memory: 'Only one running total is kept, however long the list.', parallel: 'Each number can be added on its own and the partial sums combined at the end, so the work splits across processors.' },
      moral: 'One pass over the data is the baseline everything else is measured against.',
    };
  },
});

add({
  key: 'all-pairs-count', concept: 'growth', level: 1,
  make: (r) => {
    const name = r.pick(['count_matches', 'pairs_equal', 'same_pairs']);
    return {
      title: `${name} compares every item with every other item.`,
      lines: L(`def ${name}(items):`, '    count = 0', '    for a in items:', '        for b in items:', '            if a == b:', '                count += 1', '    return count'),
      call: `${name}(make_list(range(n)))`, compute: 'n^2', memory: '1',
      parallel: { line: 2, kind: 'independent' },
      why: { compute: 'For each of the n items the inner loop runs n times: n × n steps.', memory: 'Only a counter is kept.', parallel: 'Each item\'s row of comparisons is separate work, so rows can go to different processors.' },
      moral: 'A loop inside a loop over the same data is n squared until proven otherwise.',
    };
  },
});

add({
  key: 'halve-steps', concept: 'growth', level: 2,
  make: (r) => {
    const name = r.pick(['halvings', 'steps_to_one', 'levels']);
    return {
      title: `${name} counts how many times n can be halved.`,
      lines: L(`def ${name}(n):`, '    steps = 0', '    while n > 1:', '        n = n // 2', '        steps += 1', '    return steps'),
      call: `${name}(n)`, compute: 'log n', memory: '1',
      parallel: null,
      why: { compute: 'Each step halves n, so doubling n adds just one step: logarithmic.', memory: 'A couple of numbers, whatever n is.' },
      moral: 'Halving the problem each step is how a million items take only twenty steps.',
    };
  },
});

add({
  key: 'triangle-pairs', concept: 'growth', level: 2,
  make: (r) => {
    const name = r.pick(['count_pairs', 'unique_pairs', 'handshakes']);
    return {
      title: `${name} looks at each pair of items once.`,
      lines: L(`def ${name}(items):`, '    count = 0', '    for i in range(len(items)):', '        for j in range(i):', '            count += 1', '    return count'),
      call: `${name}(make_list(range(n)))`, compute: 'n^2', memory: '1',
      parallel: { line: 2, kind: 'independent' },
      why: { compute: 'The inner loop runs 0, 1, 2, … n−1 times: about n²/2 steps, which still grows as n².', memory: 'Only a counter.', parallel: 'Each i\'s inner loop is separate work, though the rows are uneven in size.' },
      moral: 'Halving the work of a quadratic loop still leaves it quadratic.',
    };
  },
});

add({
  key: 'loop-with-halving', concept: 'growth', level: 3,
  make: (r) => ({
    title: 'levels_total adds up, for each item, how many times n can be halved.',
    lines: L('def levels_total(items):', '    total = 0', '    for x in items:', '        k = len(items)', '        while k > 1:', '            k = k // 2', '            total += 1', '    return total'),
    call: 'levels_total(make_list(range(n)))', compute: 'n log n', memory: '1',
    parallel: { line: 2, kind: 'independent' },
    why: { compute: 'n items, each doing about log n halvings: n log n.', memory: 'Two counters.', parallel: 'Each item\'s halving loop is separate work.' },
    moral: 'Multiply the loops: n outer trips times log n inner steps.',
  }),
});

add({
  key: 'first-and-last', concept: 'growth', level: 1,
  make: (r) => ({
    title: 'ends adds the first and last items of a list.',
    lines: L('def ends(items):', '    return items[0] + items[-1]'),
    call: 'ends(make_list(range(n)))', compute: '1', memory: '1',
    parallel: null,
    why: { compute: 'Two lookups by position, however long the list: constant time.', memory: 'Nothing grows.' },
    moral: 'Looking something up by position costs the same for ten items or ten million.',
  }),
});

add({
  key: 'triple-loop', concept: 'growth', level: 3,
  make: (r) => ({
    title: 'triples counts every ordered choice of three items.',
    lines: L('def triples(items):', '    count = 0', '    for a in items:', '        for b in items:', '            for c in items:', '                count += 1', '    return count'),
    call: 'triples(make_list(range(n)))', compute: 'n^3', memory: '1', sizes: [8, 16, 24, 32, 48],
    parallel: { line: 2, kind: 'independent' },
    why: { compute: 'Three nested loops over n items: n × n × n steps.', memory: 'Only a counter.', parallel: 'Each outer item\'s block of work is separate.' },
    moral: 'Each extra nested loop over the data multiplies the cost by n again.',
  }),
});

add({
  key: 'running-prefix', concept: 'growth', level: 2,
  make: (r) => ({
    title: 'prefix_sums replaces each number with the total so far.',
    lines: L('def prefix_sums(values):', '    out = list(values)', '    for i in range(1, len(out)):', '        out[i] = out[i - 1] + out[i]', '    return out'),
    call: 'prefix_sums(make_list(range(n)))', compute: 'n', memory: 'n',
    parallel: { line: 2, kind: 'chain' },
    why: {
      compute: 'One pass: linear.', memory: 'It builds a new list as long as the input.', parallel: 'Each total needs the one before it, so as written the loop is a chain: more processors cannot help.',
      further: 'A different algorithm can. Running totals are a prefix sum, and because addition can be regrouped, a parallel prefix sum (a scan) splits the list into chunks, totals each chunk at once, then passes the chunk totals along in about log n rounds. It does about twice the work, but with p processors it takes roughly n/p + log p steps instead of n.',
    },
    learnMore: SCAN,
    moral: 'A loop where each step needs the last one is a chain, and a chain does not split as written; sometimes a different algorithm can.',
  }),
});

add({
  key: 'compound', concept: 'growth', level: 1,
  make: (r) => {
    const rate = r.pick(['1.03', '1.05', '1.04']);
    return {
      title: `balance_after grows a savings balance by ${Math.round((Number(rate) - 1) * 100)}% a year, adding a deposit each year, for n years.`,
      lines: L('def balance_after(years):', '    balance = 100.0', '    for year in range(years):', `        balance = balance * ${rate} + year`, '    return balance'),
      call: 'balance_after(n)', compute: 'n', memory: '1',
      parallel: { line: 2, kind: 'chain' },
      why: {
        compute: 'One step per year.', memory: 'Only the balance is kept.', parallel: 'Each year starts from the balance the year before ended with, so the years form a chain: extra processors have nothing to do.',
        further: 'A different algorithm can put them to work. Each year is "multiply, then add", and two years in a row make one "multiply, then add" of the same kind. A parallel prefix sum (a scan) uses this: processors combine blocks of years at once, then pass the block results along, finishing every year\'s balance in about log n rounds at roughly twice the work.',
      },
      learnMore: SCAN,
      moral: 'If every step needs the last result, sharing out the loop as written cannot help; a different algorithm sometimes can.',
    };
  },
});

add({
  key: 'rolling-hash', concept: 'growth', level: 2,
  make: (r) => {
    const base = r.pick([31, 37, 131]);
    return {
      title: 'fingerprint turns a list of numbers into one number, mixing each in turn.',
      lines: L('def fingerprint(values):', '    h = 7', '    for i in range(len(values)):', `        h = (h * ${base} + values[i]) % 1000003`, '    return h'),
      call: 'fingerprint(make_list(range(n)))', compute: 'n', memory: '1',
      parallel: { line: 2, kind: 'chain' },
      why: {
        compute: 'One step per number.', memory: 'Only h is kept.', parallel: 'Each new h is built from the previous h, so the order matters and the loop is a chain.',
        further: 'Order matters, but grouping does not: each step is "multiply, then add", and two such steps make one of the same kind. So a parallel prefix sum (a scan) or a tree of combined chunks can rebuild the loop to use many processors.',
      },
      learnMore: SCAN,
      moral: 'Order-dependent mixing is a chain, however simple each step looks.',
    };
  },
});

// ---------------------------------------------------------------- hidden costs

add({
  key: 'dedupe-list', concept: 'hidden', level: 2,
  make: (r) => {
    const name = r.pick(['unique', 'dedupe', 'distinct']);
    const lines = L(`def ${name}(items):`, '    seen = make_list()', '    result = []', '    for x in items:', '        if x not in seen:', '            seen.append(x)', '            result.append(x)', '    return result');
    return {
      title: `${name} removes repeated items, keeping their order.`,
      lines, display: (l) => l.replace('make_list()', '[]'),
      call: `${name}(make_list(range(n)))`, compute: 'n^2', memory: 'n',
      culprit: { line: 4, fixed: 'n', fixLines: lines.map((l, i) => (i === 1 ? '    seen = set()' : i === 5 ? '            seen.add(x)' : l)), fixText: 'Keep seen as a set: seen = set() and seen.add(x). Checking a set takes the same time however big it is.' },
      parallel: null,
      why: { compute: '"x not in seen" searches the whole list each time, so n items each search up to n: n².', memory: 'seen and result grow with the input.' },
      moral: '"in" on a list is a loop in disguise.',
    };
  },
});

add({
  key: 'insert-front', concept: 'hidden', level: 2,
  make: (r) => ({
    title: 'reversed_list builds the list in reverse by adding each item at the front.',
    lines: L('def reversed_list(items):', '    out = make_list()', '    for x in items:', '        out.insert(0, x)', '    return out'),
    display: (l) => l.replace('make_list()', '[]'),
    call: 'reversed_list(make_list(range(n)))', compute: 'n^2', memory: 'n',
    culprit: { line: 3, fixed: 'n', fixLines: L('def reversed_list(items):', '    out = make_list()', '    for x in items:', '        out.append(x)', '    out.reverse()', '    return out'), fixText: 'Append to the end, then reverse once at the end.' },
    parallel: null,
    why: { compute: 'insert(0, x) shifts every item already in the list one place, so the shifts add up to n².', memory: 'The new list grows with the input.' },
    moral: 'Adding at the front of a list moves everything behind it.',
  }),
});

add({
  key: 'max-in-loop', concept: 'hidden', level: 3,
  make: (r) => {
    const lines = L('def scaled(values):', '    out = []', '    for v in values:', '        out.append(v / max(values))', '    return out');
    return {
      title: 'scaled divides every value by the largest value.',
      lines, call: 'scaled(make_list(range(1, n + 1)))', compute: 'n^2', memory: 'n',
      culprit: { line: 3, fixed: 'n', fixLines: L('def scaled(values):', '    out = []', '    top = max(values)', '    for v in values:', '        out.append(v / top)', '    return out'), fixText: 'Work out max(values) once, before the loop.' },
      parallel: { line: 2, kind: 'independent' },
      why: { compute: 'max(values) walks the whole list, and it runs again for every value: n².', memory: 'The output list grows with the input.', parallel: 'Each value is scaled on its own, so the work splits.' },
      moral: 'A builtin inside a loop still costs what it costs, every time.',
    };
  },
});

add({
  key: 'slice-shrink', concept: 'hidden', level: 3,
  make: (r) => ({
    title: 'total_by_slicing adds up a list by taking off the first item each time.',
    lines: L('def total_by_slicing(items):', '    total = 0', '    while items:', '        total += items[0]', '        items = items[1:]', '    return total'),
    call: 'total_by_slicing(make_list(range(n)))', compute: 'n^2', memory: 'n',
    culprit: { line: 4, fixed: 'n', fixLines: L('def total_by_slicing(items):', '    total = 0', '    for x in items:', '        total += x', '    return total'), fixText: 'Loop over the items directly instead of copying the rest of the list each time.' },
    parallel: null,
    why: { compute: 'items[1:] copies everything after the first item, every time round: n + (n−1) + … = n².', memory: 'Each copy is as long as what is left.' },
    moral: 'A slice is a copy, and copies cost as much as what they copy.',
  }),
});

add({
  key: 'count-in-loop', concept: 'hidden', level: 2,
  make: (r) => {
    const lines = L('def repeated(items):', '    out = []', '    for x in items:', '        if items.count(x) > 1:', '            out.append(x)', '    return out');
    return {
      title: 'repeated keeps the items that appear more than once.',
      lines, call: 'repeated(make_list([i // 2 for i in range(n)]))', compute: 'n^2', memory: 'n',
      culprit: { line: 3, fixed: 'n', fixLines: L('def repeated(items):', '    counts = {}', '    for x in items:', '        counts[x] = counts.get(x, 0) + 1', '    out = []', '    for x in items:', '        if counts[x] > 1:', '            out.append(x)', '    return out'), fixText: 'Count everything once in a dictionary first, then look the counts up.' },
      parallel: { line: 2, kind: 'independent' },
      why: { compute: 'items.count(x) scans the whole list for every item: n².', memory: 'The output can be as long as the input.', parallel: 'Each item\'s check is separate, so the work splits (though each is still slow).' },
      moral: 'Count once, look up many times.',
    };
  },
});

add({
  key: 'queue-pop-front', concept: 'hidden', level: 3,
  make: (r) => ({
    title: 'drain takes items from the front of a list until it is empty.',
    lines: L('def drain(queue):', '    done = 0', '    while queue:', '        queue.pop(0)', '        done += 1', '    return done'),
    call: 'drain(make_list(range(n)))', compute: 'n^2', memory: 'n',
    culprit: { line: 3, fixed: 'n', fixLines: L('def drain(queue):', '    done = 0', '    while queue:', '        queue.pop()', '        done += 1', '    return done'), fixText: 'Take from the end with pop(), or use collections.deque, which takes from the front in constant time.' },
    parallel: null,
    why: { compute: 'pop(0) shifts every remaining item forward: n + (n−1) + … = n².', memory: 'The queue itself holds n items.' },
    moral: 'The front of a list is the expensive end.',
  }),
});

// ---------------------------------------------------------------- redundant work

add({
  key: 'fib-naive', concept: 'redundant', level: 3,
  make: (r) => ({
    title: 'fib(n) works out the nth Fibonacci number by calling itself.',
    lines: L('def fib(n):', '    if n < 2:', '        return n', '    return fib(n - 1) + fib(n - 2)'),
    call: 'fib(n)', compute: '2^n', memory: null, sizes: [12, 14, 16, 18, 20],
    culprit: { line: 3, fixed: 'n', fixLines: L('def fib(n):', '    a, b = 0, 1', '    for _ in range(n):', '        a, b = b, a + b', '    return a'), fixText: 'Build up from the bottom, keeping the last two numbers, so each value is worked out once.' },
    parallel: null,
    why: { compute: 'Each call makes two more, and the same values are worked out over and over: the calls double with each step of n.', memory: 'The deepest chain of calls is n long.' },
    moral: 'Solving the same small problem twice, many times over, is exponential.',
  }),
});

add({
  key: 'prefix-recompute', concept: 'redundant', level: 2,
  make: (r) => ({
    title: 'running_totals gives the total of the first 1, 2, 3, … numbers.',
    lines: L('def running_totals(values):', '    out = []', '    for i in range(len(values)):', '        out.append(sum(values[:i + 1]))', '    return out'),
    call: 'running_totals(make_list(range(n)))', compute: 'n^2', memory: 'n',
    culprit: { line: 3, fixed: 'n', fixLines: L('def running_totals(values):', '    out = []', '    total = 0', '    for v in values:', '        total += v', '        out.append(total)', '    return out'), fixText: 'Keep a running total and add one number each time.' },
    parallel: { line: 2, kind: 'independent' },
    why: { compute: 'Each total re-adds everything before it: 1 + 2 + … + n = n².', memory: 'The output has n totals.', parallel: 'As written, each total is computed from scratch, so they are independent: wasteful, but splittable.' },
    moral: 'If you just worked something out, do not work it out again.',
  }),
});

// ---------------------------------------------------------------- space growth

add({
  key: 'grid', concept: 'space', level: 2,
  make: (r) => ({
    title: 'make_grid builds an n by n table of zeros.',
    lines: L('def make_grid(n):', '    grid = []', '    for i in range(n):', '        row = []', '        for j in range(n):', '            row.append(0)', '        grid.append(row)', '    return grid'),
    call: 'make_grid(n)', compute: 'n^2', memory: 'n^2', sizes: [32, 64, 128, 256, 512],
    parallel: null,
    why: { compute: 'It fills n × n cells.', memory: 'n rows of n cells: the table itself is n² in size.' },
    moral: 'A table of every pair takes n² memory, not just n² time.',
  }),
});

add({
  key: 'all-pairs-list', concept: 'space', level: 3,
  make: (r) => ({
    title: 'all_pairs makes a list of every pair of items.',
    lines: L('def all_pairs(items):', '    pairs = []', '    for a in items:', '        for b in items:', '            pairs.append((a, b))', '    return pairs'),
    call: 'all_pairs(make_list(range(n)))', compute: 'n^2', memory: 'n^2', sizes: [64, 128, 256, 512],
    parallel: { line: 2, kind: 'independent' },
    why: { compute: 'Every pair is made once: n².', memory: 'Every pair is also kept: the list holds n² pairs.', parallel: 'Each a\'s pairs can be made separately and joined.' },
    moral: 'Before storing every pair, ask whether you could look at them one at a time.',
  }),
});

add({
  key: 'squares-list', concept: 'space', level: 1,
  make: (r) => ({
    title: 'squares makes a list of the squares of 0 to n−1.',
    lines: L('def squares(n):', '    out = []', '    for i in range(n):', '        out.append(i * i)', '    return out'),
    call: 'squares(n)', compute: 'n', memory: 'n', sizes: [1000, 2000, 4000, 8000, 16000],
    parallel: null,
    why: { compute: 'One step per number.', memory: 'It keeps all n squares.' },
    moral: 'Keeping every result costs memory in proportion to the results.',
  }),
});

add({
  key: 'sum-squares', concept: 'space', level: 1,
  make: (r) => ({
    title: 'sum_squares adds up the squares of 0 to n−1.',
    lines: L('def sum_squares(n):', '    total = 0', '    for i in range(n):', '        total += i * i', '    return total'),
    call: 'sum_squares(n)', compute: 'n', memory: '1', sizes: [1000, 2000, 4000, 8000, 16000],
    parallel: { line: 2, kind: 'independent' },
    why: { compute: 'One step per number.', memory: 'Only the running total is kept, not the squares.', parallel: 'Each square can be computed and added separately, then the partial totals combined.' },
    moral: 'If you only need the total, do not keep the parts.',
  }),
});

module.exports = { SCENARIOS: S };
