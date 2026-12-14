import assert from 'node:assert/strict';
import { reviewCard } from '../lib/sm2.ts';
import { splitStableChunk } from '../lib/chunks.ts';
import { findHighlights } from '../lib/highlight.ts';
import { toCsv } from '../lib/csv.ts';

const now = 1_700_000_000_000;
const fresh = { ease: 2.5, interval: 0, repetitions: 0, due: now };

const again = reviewCard(fresh, 'again', now);
assert.equal(again.repetitions, 0);
assert.equal(again.due, now + 10 * 60 * 1000);

const good = reviewCard(fresh, 'good', now);
assert.equal(good.repetitions, 1);
assert.equal(good.interval, 1);

const second = reviewCard(good, 'good', now);
assert.equal(second.repetitions, 2);
assert.equal(second.interval, 6);

const easy = reviewCard(fresh, 'easy', now);
assert.equal(easy.interval, 3);

const short = splitStableChunk('Hello. ');
assert.equal(short.emit, '');

const sentence = splitStableChunk('The myocardium contracts forcefully and the valves close. The next idea');
assert.equal(sentence.emit, 'The myocardium contracts forcefully and the valves close.');
assert.ok(sentence.consumed > sentence.emit.length - 2);

const forced = splitStableChunk('word '.repeat(80), { minChars: 48, maxChars: 100 });
assert.ok(forced.emit.length > 0);
assert.ok(forced.emit.length <= 100);

const spans = findHighlights('The myocardium surrounds cellular tissue.', [
  { term: 'миокард', meaning: 'myocardium' },
  { term: 'cell', meaning: 'cell' },
]);
assert.deepEqual(spans.map((span) => span.start), [4]);
assert.equal(spans[0].label.includes('миокард'), true);

const longer = findHighlights('cell membrane potential', [
  { term: 'cell', meaning: 'cell membrane' },
]);
assert.equal(longer.length, 1);
assert.equal(longer[0].end - longer[0].start, 'cell membrane'.length);

const csv = toCsv([['term', 'meaning'], ['a,b', 'line\nbreak']]);
assert.equal(csv.split('\r\n')[1], '"a,b","line\nbreak"');

console.log('logic checks passed');
