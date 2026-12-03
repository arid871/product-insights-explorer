// Run with: node test.js
const assert = require('assert');
const core = require('./core.js');
const ev = require('./evalset.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

const rows = core.buildData();

console.log('Unit tests');
test('data is deterministic', () => assert.deepStrictEqual(core.buildData(), rows));
test('176 rows: 22 styles x 2 colorways x 4 regions', () => assert.strictEqual(rows.length, 176));
test('row ids are unique and sequential', () => assert.deepStrictEqual(rows.map(r => r.id), rows.map((_, i) => i + 1)));
test('every row has positive units and stock', () => rows.forEach(r => { assert(r.weeklyUnits > 0 && r.stock > 0); }));
test('weeksCover equals stock / weeklyUnits (1 dp)', () => rows.forEach(r =>
  assert.strictEqual(r.weeksCover, Math.round((r.stock / r.weeklyUnits) * 10) / 10)));
test('all regions and categories are known', () => rows.forEach(r => {
  assert(core.REGIONS.includes(r.region)); assert(core.CATEGORIES.includes(r.category)); }));

const cards = core.computeInsights(rows);
test('insights produce at least four cards', () => assert(cards.length >= 4, 'got ' + cards.length));
test('every card cites existing rows', () => cards.forEach(c => {
  assert(c.rowIds.length > 0); c.rowIds.forEach(id => assert(rows[id - 1] && rows[id - 1].id === id)); }));
test('cards are sorted high before medium before low', () => {
  const o = { high: 0, medium: 1, low: 2 };
  for (let i = 1; i < cards.length; i++) assert(o[cards[i - 1].severity] <= o[cards[i].severity]); });
test('overstock card rows really are 12+ weeks and falling', () => cards.filter(c => c.type === 'overstock').forEach(c =>
  c.rowIds.forEach(id => { const r = rows[id - 1]; assert(r.weeksCover >= 12 && r.trendPct < 0); })));
test('stockout card rows really are 4 weeks or less and rising', () => cards.filter(c => c.type === 'stockout').forEach(c =>
  c.rowIds.forEach(id => { const r = rows[id - 1]; assert(r.weeksCover <= 4 && r.trendPct >= 10); })));
test('slipping card is about Running in the Northeast', () =>
  assert(cards.some(c => c.type === 'slipping' && /Running is slipping in the Northeast/.test(c.title))));

test('answer: unsupported question cites nothing', () => {
  const r = core.answer('tell me a joke', rows); assert.strictEqual(r.intent, 'unsupported'); assert.strictEqual(r.rowIds.length, 0); });
test('answer: region filter limits cited rows', () => {
  const r = core.answer('overstocked in the Midwest', rows);
  r.rowIds.forEach(id => assert.strictEqual(rows[id - 1].region, 'Midwest')); });
test('answer: "north east" spelling is understood', () =>
  assert.deepStrictEqual(core.answer('what is slipping in north east', rows).rowIds, core.answer('what is slipping in the Northeast', rows).rowIds));
test('answer does not throw on odd input', () => [null, undefined, '   ', '<script>', 'x'.repeat(5000)].forEach(q => core.answer(q, rows)));

test('logger keeps a bounded ring and reports p95', () => {
  const l = core.createLogger(5);
  for (let i = 0; i < 12; i++) l.time('ask', () => core.answer('top sellers', rows));
  assert.strictEqual(l.logs().length, 5); assert.strictEqual(l.metrics().asks, 12); assert(l.metrics().p95ms >= 0); });

console.log('\nQuestion-box evaluation');
const res = ev.run(core.answer, rows);
res.results.forEach(r => console.log('  ' + (r.ok ? 'ok   ' : 'FAIL ') + r.q));
console.log('  ' + res.pass + '/' + res.total + ' pass');
if (res.pass !== res.total) failed++;

console.log('\n' + passed + ' unit tests passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
