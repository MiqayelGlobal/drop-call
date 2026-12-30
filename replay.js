// Reconstruct player one's ten calls in the captioned demo at 1:40.
// Player two is the recorded comparison score only. Never change either result.
(function (D) {
  function run(pad) {
    const match = new D.Match(13425);
    const picks = [3,1,3,pad,1,1,1,1,1,3];
    picks.forEach((p,i) => {
      match.call(0,p-1,D.ROUND*i);
      if ([3,7,9].includes(i)) match.toggle(0,D.ROUND*i);
    });
    match.advance(D.DURATION);
    return match.history.map(h=>h.calls[0].points);
  }
  function replay(pad) {
    if (![1,2,3].includes(pad)) throw new RangeError('Pick a pad from 1 to 3');
    const original=run(2), updated=run(pad);
    const total=arr=>arr.reduce((a,b)=>a+b,0);
    return {route:D.trace(D.buildCourse(13425)[3]).map(i=>i+1),
      original, score:total(updated), record:total(original),
      delta:updated.map((n,i)=>n-original[i])};
  }
  if (typeof module==='object' && module.exports) {module.exports=replay;return;}
  const $=id=>document.getElementById(id);
  const pads=Array.from(document.querySelectorAll('button[data-pad]'));
  function select(pad) {
    const r=replay(pad), hit=pad===r.route.at(-1);
    pads.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.pad)===pad)));
    $('jet').style.left=((pad-.5)*100/3)+'%';
    $('summary').textContent=hit?'You flipped the result.':'A miss. Try another pad.';
    $('score').textContent=r.score.toLocaleString('en-US');
    $('explain').textContent=hit?
      'A double on drop 4 saves '+r.delta[3]+' points. Keeping the streak adds '+r.delta.slice(4,7).join(' + ')+' on the next three drops.':
      'The jet went '+r.route.join(' → ')+'. A miss costs the double and resets the streak.';
    $('projection').hidden=false;
    $('instruction').hidden=true;
  }
  pads.forEach(b=>b.addEventListener('click',()=>select(Number(b.dataset.pad))));
  document.addEventListener('keydown',e=>{
    if(!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&/^[123]$/.test(e.key)) select(Number(e.key));
  });
})(typeof module==='object' && module.exports ? require('./engine.js') : window.DropCall);
