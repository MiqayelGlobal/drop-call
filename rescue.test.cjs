const test=require("node:test"),assert=require("node:assert/strict");
const {Match,ROUND,DURATION,trace}=require("./engine.js");
const pack=require("./rescue.js");
test("each rescue has one winning fix and a higher immediate award that loses",()=>{
  assert.equal(pack.length,12);
  assert.equal(new Set(pack.map(row=>row[0])).size,12);
  const ranks=[0,0,0];
  for (const [seed,miss,other,winner] of pack){
    function play(fix){
      const m=new Match(seed,2);
      m.course.forEach((r,i)=>{
        const pad=trace(r).at(-1);
        m.call(0,(pad+Number(miss.includes(i)&&fix!==i))%3,ROUND*i);
        m.call(1,(pad+Number(other.includes(i)))%3,ROUND*i);
      });
      m.advance(DURATION);
      return m;
    }
    const first=play(-1), target=first.pilots[1].score;
    assert.ok(first.pilots[0].score<target);
    assert.equal(miss.length,3);
    const trials=miss.map(i=>play(i)), values=trials.map((g,k)=>g.history[miss[k]].calls[0].points);
    assert.deepEqual(miss.filter((_,k)=>trials[k].pilots[0].score>target),[winner]);
    assert.ok(trials.every(g=>g.pilots[0].score!==target));
    assert.ok(values[miss.indexOf(winner)]<Math.max(...values));
    ranks[miss.indexOf(winner)]++;
  }
  assert.deepEqual(ranks,[4,4,4]);
});
