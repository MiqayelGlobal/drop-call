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

const relay=replay.relay;
test('a relay hands over the exact next route without changing any unplayed calls',()=>{
  const filmed=[3,1,3,2,1,1,1,1,1,3];
  const correct=[3,1,3,1,1,1,1,1,1,3];
  for(let i=0;i<=10;i++){
    const r=relay(filmed.slice(0,i));
    assert.equal(r.score,2325);
    assert.equal(r.next?.number,i===10?undefined:i+1);
    assert.equal(r.hits,i>3?i-1:i);
    if(i<10){
      assert.equal(r.next.route.at(-1),correct[i]);
      assert.equal(r.next.double,[3,7,9].includes(i));
    }
  }
  assert.equal(relay(correct).next,null);
  assert.equal(relay(correct).score,3025);
  assert.equal(relay(correct.slice(0,4)).swing,700);
  assert.equal(relay(correct.slice(0,4)).last.points,550);
  assert.equal(relay(correct.slice(0,4)).later,150);
  // The original miss on drop 4 ends the effect on drops 2 and 3.
  assert.equal(relay([1]).later,-25-25);
  assert.equal(relay([1]).swing,-100-25-25);
  assert.equal(relay(correct).later,0);
});
test('all 1,024 hit/miss paths agree with independent streak math after every call',()=>{
  const right=[3,1,3,1,1,1,1,1,1,3];
  const cargo=[100,100,150,200,150,200,150,100,250,250];
  for(let mask=0;mask<1024;mask++){
    const picks=[],seen=[];
    let streak=0,points=0;
    for(let i=0;i<10;i++){
      const hit=!!(mask&(1<<i));
      picks.push(hit?right[i]:right[i]%3+1);
      if(hit)points+=(cargo[i]+Math.min(75,streak*25))*([3,7,9].includes(i)?2:1);
      streak=hit?streak+1:0;
      const r=relay(picks);
      assert.equal(r.earned,points);
      assert.equal(r.last.hit,hit);
      assert.deepEqual(r.marks,[...seen,hit]);
      seen.push(hit);
      if(i===9)assert.equal(r.score,points);
    }
  }
});
test('relay rejects invalid turns, missing calls and overlong sequences',()=>{
  for(const bad of [null,'1',[-1],[0],[1,2,4],[1.1],[null],Array(2),Array(11).fill(1)]) assert.throws(()=>relay(bad),RangeError);
});
