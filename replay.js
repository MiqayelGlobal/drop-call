// Reconstruct player one's ten calls in the captioned demo at 1:40.
// Player two is the recorded comparison score only. Never change either result.
(function (D) {
  const filmed = [3,1,3,2,1,1,1,1,1,3];
  function play(picks) {
    const match = new D.Match(13425);

    picks.forEach((p,i) => {
      match.call(0,p-1,D.ROUND*i);
      if ([3,7,9].includes(i)) match.toggle(0,D.ROUND*i);
    });
    match.advance(D.DURATION);
    return match.history.map(h=>h.calls[0]);
  }
  function run(pad) {
    const picks=filmed.slice(); picks[3]=pad; return play(picks).map(c=>c.points);
  }

  // Each prefix replaces just the choices already played. Re-score all later
  // bonuses with the same engine, including the filmed choices still ahead.
  const course=D.buildCourse(13425);
  const sum=calls=>calls.reduce((n,c)=>n+c.points,0);
  function relay(choices) {
    if (!Array.isArray(choices) || choices.length>10 || [...choices].some(p=>![1,2,3].includes(p)))
      throw new RangeError('Expected up to ten pad choices');
    const i=choices.length;
    const calls=play(choices.concat(filmed.slice(i)));
    const made=calls.slice(0,i);
    const marks=made.map(c=>c.hit);
    const score=sum(calls);
    const before=i?play(choices.slice(0,-1).concat(filmed.slice(i-1))):calls;
    const next=i<10 ? {number:i+1,route:D.trace(course[i]).map(x=>x+1),
      double:calls[i].boosted,wind:course[i].wind.slice(),cargo:course[i].cargo}:null;
    return {next,score,marks,earned:sum(made),hits:marks.filter(Boolean).length,
      last:made.at(-1),swing:score-sum(before),later:sum(calls.slice(i))-sum(before.slice(i))};
  }
  function replay(pad) {
    if (![1,2,3].includes(pad)) throw new RangeError('Pick a pad from 1 to 3');
    const original=run(2), updated=run(pad);
    const total=arr=>arr.reduce((a,b)=>a+b,0);
    return {route:D.trace(D.buildCourse(13425)[3]).map(i=>i+1),
      original, score:total(updated), record:total(original),
      delta:updated.map((n,i)=>n-original[i])};
  }
  if (typeof module==='object' && module.exports) {module.exports=Object.assign(replay,{relay});return;}
  const $=id=>document.getElementById(id);
  const pads=Array.from(document.querySelectorAll('button[data-pad]'));
  const number=n=>n.toLocaleString('en-US');
  const place=p=>$('jet').style.left=((p-.5)*100/3)+'%';
  const choices=[];
  let active=false,locked=false;
  function drawMarks(r) {
    const items=course.map((_,i)=>{
      const el=document.createElement('i');
      el.className=i<choices.length?(r.marks[i]?'landed':'missed'):i===choices.length?'now':'';
      el.textContent=i<choices.length?(r.marks[i]?'✓':'×'):i+1;
      return el;
    });
    $('marks').replaceChildren(...items);
    $('marks').setAttribute('aria-label',r.hits+' landings in '+choices.length+' attempts. Ten turns in a relay.');
  }
  function drawRoute(next) {
    $('flight').textContent='DROP '+next.number+' / 10 · '+next.cargo+' CARGO'+(next.double?' · DOUBLE':'');
    const origin=next.route[0];
    const from=document.createElement('b');
    from.textContent=origin;
    $('wind').replaceChildren(from,...next.wind.map(n=>{
      const arrow=document.createElement('span'); arrow.textContent=n===1?'→':'←'; return arrow;
    }));
    $('wind').setAttribute('aria-label','Start on pad '+origin+', '+next.wind.map(n=>n===1?'right':'left').join(', '));
    place(origin);
  }
  function beginTurn(focus) {
    const r=relay(choices);
    drawRoute(r.next);
    drawMarks(r);
    locked=false;
    pads.forEach(b=>{b.disabled=false;b.className='';b.removeAttribute('aria-pressed');b.setAttribute('aria-describedby','wind')});
    $('headline').textContent='Pass the jet';
    $('rule').textContent='Move one pad per arrow. Wrap between 1 and 3. Call your landing, then pass the controls.';
    $('projection').hidden=false;
    $('instruction').hidden=true;
    $('summary').textContent='Projected score · '+number(r.earned)+' earned';
    $('score').textContent=number(r.score);
    $('explain').textContent='Turn '+r.next.number+'. Take your time. Tap a pad or press 1, 2 or 3.';
    $('handoff').hidden=true;
    if(focus)pads[0].focus();
  }
  function takeTurn(pad) {
    if(locked)return;
    locked=true;
    const {route}=relay(choices).next;
    choices.push(pad);
    const r=relay(choices),target=route.at(-1);
    place(target);
    pads.forEach((b,i)=>{
      b.disabled=true;
      b.className=i+1===target?'correct':i+1===pad?'wrong':'';
    });
    drawMarks(r);
    $('score').textContent=number(r.score);
    const change=(r.swing>0?'+':'')+number(r.swing);
    const result=r.last.hit?'Landed!':'Missed.';
    $('summary').textContent=r.next?'Projection change · '+change:'Relay complete · '+r.hits+' of 10 landed';
    $('headline').textContent=r.next?'Pass the jet':r.score>2750?'You won!':r.score===2750?'A tie!':'Run complete';
    $('explain').textContent=result+' Pad '+pad+' chosen. Route '+route.join(' → ')+'. '+r.last.points+' points this turn.'+
      (r.later?' Later streak bonuses '+(r.later>0?'+':'')+r.later+'.':'');
    $('handoff').textContent=r.next?'Next fan · Turn '+r.next.number+' →':'Start a new relay →';
    $('handoff').hidden=false;
    $('handoff').focus();
  }
  if($('handoff')) $('handoff').onclick=()=>{
    if(!locked)return;
    if(choices.length===10) choices.length=0;
    beginTurn(true);
  };
  function enterRelay() {
    if(location.hash!=='#relay') {
      if(active)location.reload();
      return;
    }
    if(active)return;
    active=true;
    document.body.classList.add('relay');
    document.title='Drop Call • Pass the jet';
    $('switch').href='replay.html';
    $('switch').textContent='Instant replay →';
    $('record').textContent='10 TURNS · BEAT 2,750';
    $('footnote').textContent='Course 13425. Your group replaces the filmed calls one at a time. The projection keeps the remaining calls and all three doubles. The original scores stay locked.';
    $('marks').hidden=false;
    beginTurn(false);
  }
  if(document.getElementById('handoff'))window.addEventListener('hashchange',enterRelay);
  if(document.getElementById('handoff'))enterRelay();
  function select(pad) {
    if(active) {takeTurn(pad); return;}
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
    if(e.repeat&&e.key==="Enter"&&active)e.preventDefault();
    if(!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&/^[123]$/.test(e.key)) select(Number(e.key));
  });
})(typeof module==='object' && module.exports ? require('./engine.js') : window.DropCall);
