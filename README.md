# ScaleFables

How does it grow, and how does it speed up? A daily puzzle that builds the instinct to ask the right scaling questions about any piece of code, whoever or whatever wrote it. Part of the Fables family, built on [FablesCore](https://github.com/Collegeville/FablesCore).

> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them. Reading ahead will spoil your own fun, so play first: [play ScaleFables](https://collegeville.github.io/ScaleFables/).

## How it plays

Each day brings one piece of Python, a diagram of tasks, or a short description of a program, with two or three linked questions answered in turn (the core's a, b, c parts):

| Label | Lens | Asks |
| --- | --- | --- |
| Big-O | Compute | As n grows, how do the steps grow? Or: tap the line that makes it slow. |
| Memory | Memory | As n grows, how does the memory it needs grow? |
| Span / Speedup | Parallel | What would more processors do? Which task limits the job? What is the most it can speed up? |

Every answer is a tap: pick a growth curve, tap the culprit line, pick a speedup picture or a number, or (in Unlimited) tap three snippets in order of growth. Two tries per question. Every puzzle ends with a one-line moral.

The week climbs: Monday and Tuesday ask Big-O with a light parallel question; Wednesday finds a hidden cost; Thursday asks all three lenses; Friday is a task diagram (work and span); Saturday a serial fraction (Amdahl's law); Sunday's capstone is a hidden cost with all three lenses.

## Nothing is asserted: everything is measured

`tools/scenarios.js` holds short Python functions, each with what it claims. `tools/build-bank.js` checks every claim with `tools/measure.py` and stops with an error if any disagrees:

- **Growth of steps:** the function runs at five input sizes. Every Python line run counts one step, and so does the hidden work inside list operations: the inputs are lists that count each element they touch when searched (`in`, `index`, `count`), copied (slices), shifted (`insert`, `pop(0)`) or walked by a builtin (`max`, `sum`). The growth class is the one whose shape best fits the counts, which is how `x in seen` inside a loop shows up as quadratic.
- **Memory:** peak memory at several sizes, less the memory at n = 1.
- **Culprit lines:** the fix must measure a lower growth class.
- **Parallel claims:** the main loop runs once in order and once in a shuffled order. Independent iterations give the same result; a chain changes it.
- **Task diagrams and serial fractions** are worked out exactly (longest chain, work ÷ span, Amdahl's law), and a diagram is kept only if one task is clearly the one to speed up.

Clarity passes then run over every question (issues #5 and #24):

- **The input:** every code puzzle says what it is given, worded from the exact call used to measure it, so the words and the measurement can't disagree: "Input: items is a list of the n whole numbers 0, 1, …, n − 1." Memory questions ask about the extra memory, not counting the input, since memory is measured after the input is built.
- **What n is:** any question that asks how something grows with n says what n is. Code with no input line, whose title does not already say, gets one sentence from its parameters, such as "Here n is len(items), the number of items in the list."
- **Shared totals:** a loop that adds to one total or count, or appends to one list, is only safe to split across processors as a reduction: each keeps its own partial result and the parts are combined at the end. Questions about splitting such a loop say so in the prompt, and the explanation says why updating one shared total from every processor would be a race.
- **Chains that a different algorithm can split** (issue #30): running totals, compound growth and rolling hashes are chains as written, so sharing out the loop gains nothing, which is the answer. Their explanations then say how a parallel prefix sum (a scan) rebuilds them to use many processors, and link to further reading, which FablesCore 0.14.0 and later shows after the moral.
- **Bytes for each step** (issue #43): questions that ask how many bytes a loop moves for each arithmetic step say what counts as a step (+, −, ×, ÷), and their explanations name the list items read and written and the arithmetic done, worded from the code shown and checked against the measured counts.

Each explanation quotes the measurement, for example "n = 64 took 132 steps, n = 1,024 took 2,052 (×16 for ×16 the input)".

## The bank

`node tools/build-bank.js` (about 10 seconds) writes `puzzles/bank.js`. With every pool below, it now holds 168 days of daily puzzles, from 2026-11-23 through 2027-05-09, and 186 Unlimited questions. The first edition is four weeks of daily puzzles (28 days, 64 questions) and 60 Unlimited questions across growth rates, hidden costs, redundant work, memory growth, work and span, and speedup limits. No scenario appears twice in a week. The game went live on its first day, 2026-11-23.

Later material comes in **pools**, one file each in `tools/pools/`. A pool adds whole weeks of daily puzzles after the ones before it, plus Unlimited puzzles at the end of that list, so adding a pool never changes an earlier puzzle (`test/fixtures/bank-v1.json` pins the first edition). Pools so far:

1. **Data movement:** bytes moved for each arithmetic step, whether the arithmetic or the memory is the limit, when more cores stop helping, and versions that move less data. Reads, writes and arithmetic are counted by running each loop with instrumented lists; the rest is worked out exactly from those counts and the machine each puzzle describes (no caches).
2. **All three lenses:** how the steps, the memory held and the data moved each grow, for the same code, and which grows fastest. All three are measured.
3. **Communication:** grouping messages, spreading news, short edges, everyone talking to everyone, and where adding machines stops helping. Each exchange is carried out message by message under the costs the puzzle states.
4. **Cache effects:** lines, fitting in the cache, rows and columns, chunks, and loop order. Every count comes from running the code through a simulated cache.
5. **Two ways to do it:** two versions of the same job (a set or a list, binary search or a scan, a marker or pop(0)). How each one's steps and memory grow, which wins for large n, and which wins at n = 4, where the slower-growing version can lose. Both versions are measured at every size.
6. **Grids:** code on an n by n grid, where n is the side: a row, the edges, the whole grid, a copy, pairs of rows, a matrix times itself, searches that use order, and a grid that shrinks by halves. How the steps and memory grow with the side, how many times the steps when the side doubles, and which grows faster. All of it is measured.
7. **Searching and sorting** (two weeks, CS1 level, added 2026-12-08 from the Course Fables CS1 dry run): selection, insertion, bubble and merge sort against each other and against Python's `sorted()`; insertion sort and an early-stopping bubble sort on data already in order; sorting once and then binary searching; the top three or the middle value without sorting everything. Plus **tracing** days: the list after one and two passes of selection, insertion or bubble sort, and how many times binary search loops for a number found and one missing. Python's own sort runs out of sight of the line counter, so `tools/measure.py` counts each comparison it makes; every traced list, right or wrong, comes from running the code shown, stopped after the asked-for passes. `test/fixtures/bank-v2.json` pins every puzzle before this pool.

## Phases

- **Phase 1:** the compute and memory lenses with sequential and parallel questions, concepts 1 to 6 (growth rates, hidden costs, redundant work, space growth, work and span, speedup limits) and the capstones that mix them.
- **Phase 2:** the data movement and bandwidth lens, capstones that weigh all three lenses, communication costs between machines, and cache effects. Added as pools (above).

## Preview

In GitHub Desktop, choose **Repository > Show in Finder** and double-click `index.html`. Add `?date=2026-11-27` to the address to see a task diagram, or `?date=2026-11-29` for a Sunday capstone.

## Publishing and FablesCore

As for CodeFables: `.github/workflows/publish.yml` tests, builds `dist/` with only daily puzzles through today, and deploys to GitHub Pages every day and on every push to `main` (one-time setup: **Settings > Pages**, source **GitHub Actions**). The `fables-core` folder is FablesCore, kept current by the **Update FablesCore** workflow (one-time setup: **Settings > Actions > General**, allow Actions to create pull requests).

## Tests

`npm test` (Node 20 or later and python3): the measurement classifies known code correctly, the order check tells independent iterations from a chain, the committed bank is what the builder makes (with exact counts set aside, since they can differ slightly between Python versions), every question is well formed, no scenario repeats within a week, and the published site holds only puzzles through today.

## License

Code is under the [MIT License](LICENSE). Documents, written content, images, audio, and video are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead, appear in this repo or on anything built from it. All images are created together with Claude, so Michael A. Heroux owns them and they are licensed CC BY 4.0. The only exception is Michael himself: his standard professional portrait and an occasional informal photo. Any other exception needs Michael's explicit approval for that specific case. Future contributors, including AI coding sessions, must follow this policy.
