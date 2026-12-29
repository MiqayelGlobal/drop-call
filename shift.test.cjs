const {test}=require('node:test')
const assert=require('node:assert/strict')
const {trace}=require('./engine.js')
const {shiftDrill}=require('./relay.js')
test('each 2–5 arrow route changes its landing, preserves every move and stays outside the scored run',()=>{
 let n=0
 for(let size=2;size<=5;size++)for(let bits=0;bits<2**size;bits++)for(let start=0;start<3;start++)for(let shift=1;shift<=2;shift++){
   const wind=Array.from({length:size},(_,i)=>(bits>>i)&1?1:-1)
   const original=Object.freeze({wind:Object.freeze(wind),start,cargo:250})
   const practice=shiftDrill(original,shift)
   assert.equal(practice.start,(start+shift)%3)
   assert.notEqual(trace(practice).at(-1),trace(original).at(-1))
   assert.deepEqual(practice.wind,wind)
   assert(Object.isFrozen(practice.wind))
   assert(!('cargo' in practice))
   assert.deepEqual(trace(practice),trace(original).map(x=>(x+shift)%3))
   n++
 }
 assert.equal(n,360)
})
test('no repeat of the same landing and no unsupported rotation',()=>{
 for(const shift of [0,3,-1,NaN,1.5,'2'])assert.throws(()=>shiftDrill({start:0,wind:[1,1]},shift),RangeError)
})
