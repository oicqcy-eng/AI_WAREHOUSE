const assert = require('node:assert/strict');
const { validateDraws, makeRng, sampleWithoutReplacement, statsForPool, combinationFromStrategy, specFor } = require('../scripts/common');

const dlt = [
  {issue:'1',date:'2024-01-01',frontNumbers:[1,2,3,4,5],backNumbers:[1,2]},
  {issue:'2',date:'2024-01-02',frontNumbers:[2,3,4,5,6],backNumbers:[2,3]},
  {issue:'3',date:'2024-01-03',frontNumbers:[1,3,5,7,9],backNumbers:[1,4]}
];
assert.deepEqual(validateDraws('dlt', dlt), []);
assert.equal(validateDraws('dlt', [{...dlt[0], frontNumbers:[1,1,2,3,4]}]).length > 0, true);
assert.equal(validateDraws('dlt', [{...dlt[0], backNumbers:[1,13]}]).length > 0, true);
const pool = specFor('dlt').pools[0];
const s = statsForPool(dlt, pool);
assert.equal(s.frequency[1], 2);
assert.equal(s.omission[1], 0);
assert.equal(s.omission[2], 1);
assert.equal(s.omission[35], null);
const a = sampleWithoutReplacement(1,35,5,makeRng(123));
assert.equal(a.length, 5);
assert.equal(new Set(a).size, 5);
assert.deepEqual(a, sampleWithoutReplacement(1,35,5,makeRng(123)));
for (const strategy of ['random','hot','cold']) {
  const c = combinationFromStrategy('dlt',dlt,strategy,makeRng(8));
  assert.equal(c.frontNumbers.length,5);
  assert.equal(new Set(c.frontNumbers).size,5);
  assert.equal(c.backNumbers.length,2);
  assert.equal(new Set(c.backNumbers).size,2);
}
const ssq = [{issue:'2024001',date:'2024-01-01',redNumbers:[1,2,3,4,5,6],blueNumber:7}];
assert.deepEqual(validateDraws('ssq',ssq),[]);
console.log('全部测试通过。');
