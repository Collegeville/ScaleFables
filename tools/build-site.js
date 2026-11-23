#!/usr/bin/env node
// Builds the published site into dist/: node tools/build-site.js [YYYY-MM-DD]
// Copies the game, and writes a puzzle bank holding only the daily puzzles up to today (in the
// game's time zone), so tomorrow's answers can't be read from the site. Unlimited puzzles are
// all included. The repo itself keeps the full bank, so previewing from Finder shows everything.
'use strict';
const { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const Fables = require('../fables-core/fables.js');

const ROOT = join(__dirname, '..');
const TIME_ZONE = 'America/Chicago';
const FILES = ['index.html', 'game.js', 'game.css', 'fables-core', 'icons'];

function loadBank() {
  const sandbox = {};
  new Function('window', readFileSync(join(ROOT, 'puzzles', 'bank.js'), 'utf8'))(sandbox);
  return sandbox.SCALEFABLES_BANK;
}

function buildSite(today = Fables.today(new Date(), TIME_ZONE), out = join(ROOT, 'dist')) {
  const bank = loadBank();
  const published = { ...bank, daily: bank.daily.filter((p) => Fables.dayNumber(p.date) <= Fables.dayNumber(today)) };
  Fables.assertBank(published);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'puzzles'), { recursive: true });
  for (const f of FILES) cpSync(join(ROOT, f), join(out, f), { recursive: true });
  writeFileSync(join(out, 'puzzles', 'bank.js'), `window.SCALEFABLES_BANK = ${JSON.stringify(published)};\n`);
  return { today, daily: published.daily.length, unlimited: published.unlimited.length };
}

module.exports = { buildSite, loadBank };

if (require.main === module) {
  const r = buildSite(process.argv[2]);
  console.log(`dist/ built for ${r.today}: ${r.daily} daily puzzles published, ${r.unlimited} unlimited.`);
}
