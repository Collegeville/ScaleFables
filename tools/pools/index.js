// The pools, in the order they were added. Append only: a pool's weeks follow the ones before it,
// so reordering or removing a pool would change puzzles that are already published.
//
// A pool exports { key, concept, weeks, plan(tools) }, where plan returns
//   days       one entry per day, Monday to Sunday for each week: { level, context, parts }
//   unlimited  [{ level, context, question, moral }]
// Every answer must come from a measurement or an exact calculation.
'use strict';
const POOLS = [
  require('./data-movement.js'),
  require('./lenses.js'),
  require('./communication.js'),
  require('./cache.js'),
  require('./two-ways.js'),
  require('./grids.js'),
  require('./sorting.js'),
];
module.exports = { POOLS };
