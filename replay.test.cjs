const test=require('node:test');
const assert=require('node:assert/strict');
const replay=require('./replay.js');
test('course 13425 reproduces the ten original point awards shown at 1:40',()=>{
  assert.deepEqual(replay(2).original,[100,125,200,0,150,225,200,350,325,650]);
  assert.deepEqual(replay(2).route,[1,2,3,1]);
});
test('one better call flips the projection with three later bonuses, keeping the score on file',()=>{
  const r=replay(1);
  assert.equal(r.score,3025);
  assert.equal(r.record,2325);
  assert.deepEqual(r.delta,[0,0,0,550,75,50,25,0,0,0]);
  assert.equal(replay(3).score,2325);
  assert.equal(replay(2).score,2325);
  for(const bad of [null,'1',0,4,1.5])assert.throws(()=>replay(bad),RangeError);
});
