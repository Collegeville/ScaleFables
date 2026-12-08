"""Measures ScaleFables snippets for the bank builder (tools/build-bank.js).

Every growth rate, memory class and parallel claim in the bank comes from here, by running the
code, never from a hand-written answer.

Input (JSON on stdin): [{"key", "code", "sizes", "measure": "ops" | "mem" | "order" | "data" | "result"}]
  The code defines work(n). "ops" counts the steps work(n) takes at each size; "mem" measures its
  peak memory; "order" runs it with its loop in the given order and in a shuffled order and says
  whether the result changed (which is what decides if the iterations could run in parallel);
  "result" runs it once and reports what it returns (for tracing questions).

Output (JSON): {key: {"values": [...], "class": "n^2", "fit": {...}} or {"same": true/false}}

Counting steps: every Python line run inside the snippet counts one, and the hidden work inside
list operations counts too. Snippets build their lists with make_list(...), a list that counts
each element it touches when searched (in, index, count), copied (slices), shifted (insert,
pop(0)) or walked by a builtin (max, min, sum). That is how "x in items" inside a loop shows up
as quadratic, as it really is. Python's own sort (sorted(), list.sort) counts each comparison it
makes.
"""
import json
import math
import random
import sys
import tracemalloc

OPS = [0]


class CountingList(list):
    def _touch(self, k):
        OPS[0] += k

    def __contains__(self, x):
        for i, v in enumerate(list.__iter__(self)):
            OPS[0] += 1
            if v == x:
                return True
        return False

    def index(self, x, *args):
        for i, v in enumerate(list.__iter__(self)):
            OPS[0] += 1
            if v == x:
                return i
        raise ValueError(x)

    def count(self, x):
        self._touch(len(self))
        return list.count(self, x)

    def __iter__(self):
        for v in list.__iter__(self):
            OPS[0] += 1
            yield v

    def __getitem__(self, i):
        if isinstance(i, slice):
            out = CountingList(list.__getitem__(self, i))
            self._touch(len(out))
            return out
        return list.__getitem__(self, i)

    def insert(self, i, x):
        self._touch(max(1, len(self) - i))
        list.insert(self, i, x)

    def pop(self, i=-1):
        self._touch(len(self) - i if i >= 0 else 1)
        return list.pop(self, i)

    def copy(self):
        self._touch(len(self))
        return CountingList(self)

    def __add__(self, other):
        self._touch(len(self) + len(other))
        return CountingList(list.__add__(self, other))

    def sort(self, key=None, reverse=False):
        list.sort(self, key=_compared(key), reverse=reverse)


def make_list(items=()):
    return CountingList(items)


# Python's own sort runs in C, out of sight of the line counter, so its comparisons are counted
# directly: every item is wrapped in a key that counts each comparison the sort makes (pool
# "sorting", 2026-12-08). sorted() is replaced by a version that does this; list.sort above too.
class _Counted:
    __slots__ = ("v",)

    def __init__(self, v):
        self.v = v

    def __lt__(self, other):
        OPS[0] += 1
        return self.v < other.v


def _compared(key):
    return lambda x: _Counted(key(x) if key else x)


def counting_sorted(seq, key=None, reverse=False):
    items = [x for x in seq]  # walking a counted list counts each item
    return CountingList(sorted(items, key=_compared(key), reverse=reverse))


# ---------- data movement: list items that count each read and write, and numbers that count each
# arithmetic step done on them.
DATA = {"reads": 0, "writes": 0, "steps": 0}


class Num:
    def __init__(self, v):
        self.v = v

    def __gt__(self, o):
        return self.v > (o.v if isinstance(o, Num) else o)

    def _step(self, other, f):
        DATA["steps"] += 1
        return Num(f(self.v, other.v if isinstance(other, Num) else other))

    def __add__(self, o):
        return self._step(o, lambda a, b: a + b)

    def __radd__(self, o):
        return self._step(o, lambda a, b: b + a)

    def __sub__(self, o):
        return self._step(o, lambda a, b: a - b)

    def __rsub__(self, o):
        return self._step(o, lambda a, b: b - a)

    def __mul__(self, o):
        return self._step(o, lambda a, b: a * b)

    def __rmul__(self, o):
        return self._step(o, lambda a, b: b * a)

    def __truediv__(self, o):
        return self._step(o, lambda a, b: a / b)

    def __rtruediv__(self, o):
        return self._step(o, lambda a, b: b / a)


class DataList:
    def __init__(self, items=()):
        self.items = [float(x) for x in items]

    def __getitem__(self, i):
        DATA["reads"] += 1
        return Num(self.items[i])

    def __setitem__(self, i, x):
        DATA["writes"] += 1
        self.items[i] = x.v if isinstance(x, Num) else x


def count_data(code, n):
    """Reads, writes and arithmetic steps of target, and its result: what it returns, or else the
    last list it was given."""
    env = {"make_list": DataList, "blank": (lambda k: DataList([0.0] * k)), "__name__": "__puzzle__"}
    exec(compile(code, "<puzzle>", "exec"), env)
    args = env["setup"](n)
    for k in DATA:
        DATA[k] = 0
    out = env["target"](*args)
    counts = dict(DATA)
    last = [a for a in args if isinstance(a, DataList)][-1]
    return counts, repr(out.v) if isinstance(out, Num) else repr(last.items)


# ---------- a simulated cache: lines of 8 numbers, the least recently used line dropped when full.
class Cache:
    def __init__(self, lines):
        self.lines, self.held, self.accesses, self.fetches, self.next = lines, [], 0, 0, 0

    def touch(self, line):
        self.accesses += 1
        if line in self.held:
            self.held.remove(line)
        else:
            self.fetches += 1
            if len(self.held) == self.lines:
                self.held.pop(0)
        self.held.append(line)


def run_cache(code, n, lines):
    cache = Cache(lines)

    class CachedList:
        def __init__(self, items=()):
            self.items = [float(x) for x in items]
            self.first = cache.next
            cache.next += (len(self.items) + 7) // 8  # each list starts on a new line

        def __getitem__(self, i):
            cache.touch(self.first + i // 8)
            return self.items[i]

        def __setitem__(self, i, x):
            cache.touch(self.first + i // 8)
            self.items[i] = x

    env = {"make_list": CachedList, "__name__": "__puzzle__"}
    exec(compile(code, "<puzzle>", "exec"), env)
    env["target"](*env["setup"](n))
    return {"accesses": cache.accesses, "fetches": cache.fetches}


CLASSES = {
    "1": lambda n: 1.0,
    "log n": lambda n: math.log2(n),
    "n": lambda n: float(n),
    "n log n": lambda n: n * math.log2(n),
    "n^2": lambda n: float(n * n),
    "n^3": lambda n: float(n ** 3),
    "2^n": lambda n: 2.0 ** n,
}


def classify(sizes, values, candidates=None):
    """The growth class whose shape best matches the measurements: the one for which
    value / f(n) stays most nearly constant across the sizes."""
    best, best_spread, spreads = None, None, {}
    for name, f in CLASSES.items():
        if candidates and name not in candidates:
            continue
        if name == "2^n" and max(sizes) > 60:
            continue  # exponential code can only be run at small sizes, so only test it there
        ratios = [v / f(n) for n, v in zip(sizes, values) if v > 0]
        if len(ratios) < len(sizes):
            continue
        lo, hi = min(ratios), max(ratios)
        spread = hi / lo if lo > 0 else float("inf")
        spreads[name] = round(spread, 3)
        if best_spread is None or spread < best_spread:
            best, best_spread = name, spread
    return best, spreads


def prepare(code, n, order=None, plain=False):
    """Runs the code's definitions and builds its input, outside any measurement. The snippet's
    input is not part of its cost: only what target(*args) does is counted. `plain` uses ordinary
    lists (memory and order checks need no step counting, and counting would slow them down)."""
    env = {"make_list": list if plain else make_list, "blank": (lambda k: [0.0] * k), "__name__": "__puzzle__", "ORDER": order or (lambda seq: seq),
           "scrambled": scrambled}
    if not plain:
        env["sorted"] = counting_sorted
    exec(compile(code, "<puzzle>", "exec"), env)
    return env["target"], env["setup"](n)


def run(code, n, order=None):
    target, args = prepare(code, n, order, plain=True)
    return target(*args)


def count_ops(code, n):
    OPS[0] = 0

    def tracer(frame, event, arg):
        if frame.f_code.co_filename == "<puzzle>":
            if event == "line":
                OPS[0] += 1
            return tracer
        return None

    target, args = prepare(code, n)
    OPS[0] = 0
    sys.settrace(tracer)
    try:
        target(*args)
    finally:
        sys.settrace(None)
    return OPS[0]


def peak_memory(code, n):
    target, args = prepare(code, n, plain=True)
    tracemalloc.start()
    try:
        result = target(*args)
        _, peak = tracemalloc.get_traced_memory()
        del result
    finally:
        tracemalloc.stop()
    return peak


def shuffled(seq):
    items = list(seq)
    random.Random(7).shuffle(items)
    return items


def scrambled(n):
    """The whole numbers 0 to n - 1 in a fixed scrambled order: the input for sorting puzzles."""
    return shuffled(range(n))


def main():
    sys.setrecursionlimit(10000)
    out = {}
    for job in json.load(sys.stdin):
        sizes = job["sizes"]
        if job["measure"] == "order":
            n = sizes[-1]
            plain = run(job["code"], n)
            mixed = run(job["code"], n, order=shuffled)
            # Independent iterations that append their results produce the same items in another
            # order, so lists are compared as collections; a chain changes the values themselves.
            same = plain == mixed or (isinstance(plain, list) and isinstance(mixed, list) and sorted(map(repr, plain)) == sorted(map(repr, mixed)))
            out[job["key"]] = {"same": same}
            continue
        if job["measure"] == "data":
            # Per pass of the loop: the difference between two sizes, so nothing outside it counts.
            small, large = sizes
            a, _ = count_data(job["code"], small)
            b, result = count_data(job["code"], large)
            per = {k: (b[k] - a[k]) / (large - small) for k in b}
            assert all(v == int(v) for v in per.values()), (job["key"], per)
            out[job["key"]] = {**{k: int(v) for k, v in per.items()}, "result": result}
            continue
        if job["measure"] == "result":
            target, args = prepare(job["code"], 0, plain=True)
            out[job["key"]] = {"result": repr(target(*args))}
            continue
        if job["measure"] == "cache":
            out[job["key"]] = run_cache(job["code"], *sizes)
            continue
        if job["measure"] == "traffic":
            # How the list items read and written grow with n.
            values = [sum(count_data(job["code"], n)[0][k] for k in ("reads", "writes")) for n in sizes]
            cls, spreads = classify(sizes, values)
        elif job["measure"] == "ops":
            values = [count_ops(job["code"], n) for n in sizes]
            cls, spreads = classify(sizes, values)
        else:
            # Memory has a fixed overhead (the call, a few objects) that hides growth at small sizes,
            # so the peak at n = 1 is taken off first. Under 2 KB of growth at every size counts
            # as constant memory.
            base = peak_memory(job["code"], 1)
            values = [max(peak_memory(job["code"], n) - base, 1) for n in sizes]
            if max(values) < 2048:
                cls, spreads = "1", {}
            else:
                # Lists grow in steps, which blurs n against n log n; memory in these puzzles is
                # constant, linear, quadratic or cubic, so only those are compared.
                cls, spreads = classify(sizes, values, ["1", "n", "n^2", "n^3"])
        out[job["key"]] = {"values": values, "class": cls, "fit": spreads}
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
