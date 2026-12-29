(() => {
  "use strict"
  const get=id=>document.getElementById(id)
  const kit=window.NightCup, deck=window.CUP_SEEDS
  const key='dropcall-cup-v1'
  const fresh=step=>kit.state({offset:step??Math.floor(Math.random()*deck.length),history:[]},deck)
  const sides=['Player 1','Player 2']
  let current,frame,action=null
  let memoryOnly=false
  try{
    const raw=localStorage.getItem(key)
    current=raw?kit.state(JSON.parse(raw),deck):fresh()
  }catch{current=fresh();memoryOnly=true}
  const name=id=>id===undefined?'To be decided':kit.NAMES[id]
  const icon=id=>id===undefined?'<span class="emblem unknown" aria-hidden="true">·</span>':
    '<span aria-hidden="true" class="emblem e'+id+'">'+String.fromCharCode(65+id)+'</span>'
  const round=n=>n<4?'Quarterfinal':n<6?'Semifinal':'Final'
  const label=r=>r===null?'—':r.toLocaleString('en-US')
  function save(){
    try{localStorage.setItem(key,kit.save(current));memoryOnly=false}catch{memoryOnly=true}
    get('saved').textContent=memoryOnly?'This session only':'Saved on device'
  }
  function ask(title,body,accept,onConfirm){
    if(get('panel').open)return
    get('title').textContent=title
    get('copy').innerHTML=body
    get('confirm').textContent=accept
    get('cancel').hidden=!onConfirm
    action=onConfirm
    get('panel').returnValue=''
    get('panel').showModal()
    ;(onConfirm?get('cancel'):get('confirm')).focus()
  }
  // Commit the operator's decision in the submit event. A later close event
  // can otherwise observe the next dialog or a stale course after undo.
  get('panel').oncancel=()=>{action=null}
  get('panel').querySelector('form').onsubmit=event=>{
    event.preventDefault()
    const chosen=event.submitter===get('confirm')?action:null
    action=null
    get('panel').close(chosen?'confirm':'cancel')
    if(chosen)chosen()
  }
  function render(){
    save()
    const {draw,history,index,bracket,pair,champion,ties,next}=current
    const last=history.at(-1)
    get('progress').innerHTML=Array.from({length:7},(_,n)=>'<i class="'+(index>n?'done':index===n?'live':'')+'"></i>').join('')
    get('progressLabel').textContent=index+' of 7 decided'
    get('match-name').textContent=pair?(ties?'Tiebreak '+ties+' · ':round(index)+' · ')+'Match '+(index+1):'Champion'
    get('bracket').innerHTML=[[0,1,2,3],[4,5],[6]].map((ns,c)=>
      '<section class="lane lane'+c+'"><h3>'+['Quarterfinals','Semifinals','Final'][c]+'</h3><div>'+
      ns.map(n=>{
        const duel=draw[n]
        return '<div class="pair '+(n===index?'active':duel?'played':'waiting')+'"'+(n===index?' aria-current="step"':'')+'>'+
          bracket[n].map((id,i)=>'<div class="slot '+(duel?.win===i?'win':duel?'loss':id===undefined?'empty':'')+'">'+icon(id)+'<span class="name">'+name(id)+'</span>'+
            (duel?'<b>'+label(duel.results[i].score)+'</b>':'')+'</div>').join('')+'</div>'
      }).join('')+'</div></section>'
    ).join('')
    get('trail').hidden=!last
    if(last){
      const heading=last.win===null?'Dead heat':name(last.ids[last.win])+' advanced'
      get('last').textContent=heading+' · '+last.ids.map((id,i)=>name(id)+' '+label(last.results[i].score)).join(' / ')+
        (last.sprint?' · First call '+(last.sprint.pad+1)+', landing '+(last.sprint.target+1):last.win!==null&&last.results[0].score===last.results[1].score?(last.results[0].hits!==last.results[1].hits?' · More hits':' · Longer streak'):'')
    }
    get('undo').disabled=!last
    get('reset').hidden=!pair
    get('match').classList.toggle('won',!pair)
    get('pilots').innerHTML=pair?pair.map((id,i)=>'<div class="pilot side'+i+'">'+icon(id)+'<div><small>'+sides[i]+'</small><h2>'+name(id)+'</h2><p>'+['A S D · W boost','J K L · I boost'][i]+'</p></div></div>').join('<span class="versus">VS</span>'):
      '<div class="champ"><svg viewBox="0 0 216 160" aria-hidden="true"><use href="#badge"/></svg><h2>'+name(champion)+'</h2><p>Three straight wins</p></div>'
    get('status').textContent=pair?(ties?'Same pair. One call on a fresh route settles the tie. A miss gives the other pilot the win.':'Call the landing pad before time runs out. Three boosts per player.'):'Final score · '+label(draw[6].results[draw[6].win].score)
    get('launch').innerHTML=pair?(ties?'Play tiebreak':'Play duel')+' <span aria-hidden="true">→</span>':'Run a new cup <span aria-hidden="true">↻</span>'
    get('course').textContent=pair?(ties?'Overtime · Course '+next:'60 seconds · Course '+next+' · 3,175 max'):'7 matches decided · '+history.length+' rounds played'
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      get('pilots').animate([{opacity:.25,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:230,easing:'ease-out'})
    }
  }
  function closeGame(){
    frame?.remove()
    frame=null
    get('play').hidden=true
    get('host').hidden=false
    render()
    get('launch').focus({preventScroll:true})
    if(innerWidth<810)get('match').scrollIntoView({block:'nearest'})
  }
  // One extra call instead of re-running a matching perfect strategy forever.
  let activeSprint=null
  const sprintKeys=['ASD','JKL']
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
  const pilotsGrid=document.querySelector('.extraSeats')
  function sprintBack(){
    if(!activeSprint)return
    clearTimeout(activeSprint.timer)
    activeSprint=null
    get('sprint').hidden=true
    closeGame()
  }
  function startSprint(){
    const {pair,next,history}=current
    const tie=history.at(-1)
    if(!pair||!current.ties||activeSprint||frame)return
    const state=activeSprint={seed:next,ready:[false,false],turn:'waiting',timer:null}
    get('host').hidden=true
    get('sprint').hidden=false
    get('sprintDone').hidden=true
    get('sprintBack').hidden=false
    get('tieScore').textContent='Tied at '+label(tie.results[0].score)+' · Course '+next
    get('extraTitle').textContent='One call decides it'
    get('extraRoute').textContent='Ready both pilots to reveal the route'
    get('sprintStatus').textContent='Both pilots must be ready.'
    get('sprintHelp').textContent='Follow five arrows. Wrap from pad 3 to 1. The first pilot to call wins if correct. A miss gives the other pilot the win.'
    pilotsGrid.replaceChildren()
    pair.forEach((id,i)=>{
      const seat=document.createElement('div')
      seat.className='extraSeat side'+i
      seat.innerHTML=icon(id)+'<h2>'+name(id)+'</h2><button type="button" class="arm">Ready · '+(i===0?'W':'I')+'</button><div class="callers" hidden></div>'
      seat.querySelector('.arm').onclick=()=>arm(i)
      for(let pad=0;pad<3;pad++){
        const btn=document.createElement('button')
        btn.textContent=String(pad+1)+' · '+sprintKeys[i][pad]
        btn.setAttribute('aria-label',name(id)+' pad '+(pad+1))
        btn.onclick=()=>pick(i,pad)
        seat.querySelector('.callers').append(btn)
      }
      pilotsGrid.append(seat)
    })
    get('extraTitle').focus()
    get('sprint').scrollIntoView({block:'start',behavior:'instant'})
    function arm(p){
      if(state.turn!=='waiting'||state.ready[p]||activeSprint!==state)return
      state.ready[p]=true
      const btn=pilotsGrid.children[p].querySelector('.arm')
      btn.disabled=true
      btn.textContent='Ready ✓'
      if(!state.ready.every(Boolean)){
        get('sprintStatus').textContent='Waiting for '+name(pair[1-p])
        return
      }
      state.turn='countdown'
      get('sprintBack').hidden=true
      get('sprintStatus').textContent='Hands ready. First call is final.'
      const count=n=>{
        if(activeSprint!==state)return
        if(n){
          get('extraRoute').textContent=String(n)
          state.timer=setTimeout(()=>count(n-1),690)
          return
        }
        const route=kit.sprintRoute(next)
        get('extraRoute').innerHTML='<span>Start <b>'+(route.start+1)+'</b></span>'+route.wind.map(d=>'<i aria-label="'+(d<0?'left':'right')+'">'+(d<0?'←':'→')+'</i>').join('')
        get('sprintStatus').textContent='Call the landing pad now'
        for(const seat of pilotsGrid.children){
          seat.querySelector('.arm').hidden=true
          seat.querySelector('.callers').hidden=false
        }
        if(!reduced())get('extraRoute').animate([{transform:'translateY(4px)'},{transform:'none'}],{duration:130})
        state.turn='go'
      }
      count(3)
    }
    function pick(p,pad){
      if(activeSprint!==state||state.turn!=='go')return
      state.turn='done'
      current=kit.sprint(current,deck,next,p,pad)
      save()
      const entry=current.history.at(-1)
      const winner=name(pair[entry.win])
      for(const seat of pilotsGrid.querySelectorAll('button'))seat.disabled=true
      pilotsGrid.children[entry.win].classList.add('winner')
      get('extraTitle').textContent=winner+' advances'
      get('sprintHelp').textContent=name(pair[p])+' called pad '+(pad+1)+'. The jet landed on pad '+(entry.sprint.target+1)+'.'
      get('sprintStatus').textContent=(p===entry.win?'Correct first call':'Missed first call')+' · The tied scores stay on record.'
      get('sprintDone').hidden=false
      get('sprintDone').focus()
    }
    state.arm=arm
    state.pick=pick
  }
  get('sprintBack').onclick=sprintBack
  get('sprintDone').onclick=sprintBack
  document.addEventListener('keydown',event=>{
    if(!activeSprint||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return
    const key=event.code.replace(/^Key/,'')
    if(key==='W'||key==='I'){event.preventDefault();activeSprint.arm(key==='W'?0:1);return}
    for(let seat=0;seat<2;seat++){
      const p=sprintKeys[seat].indexOf(key)
      if(p!==-1&&key.length===1){event.preventDefault();activeSprint.pick(seat,p);return}
    }
  })
  // No one loses a start to an app switch.
  function stopSprint(){
    if(activeSprint&&['go','countdown'].includes(activeSprint.turn))sprintBack()
  }
  addEventListener('blur',stopSprint)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSprint()})
  function play(){
    if(frame||activeSprint)return
    if(current.ties)return startSprint()
    frame=document.createElement('iframe')
    frame.title='Match '+(current.index+1)+' · '+current.pair.map(name).join(' versus ')
    frame.src='./index.html?cup=1&seed='+current.next+'&pilots='+current.pair.join(',')
    frame.onload=()=>frame?.focus()
    get('host').hidden=true
    get('play').hidden=false
    get('play').append(frame)
  }
  window.addEventListener('message',e=>{
    if(!frame||e.source!==frame.contentWindow||!FlightRecorder.acceptOrigin(location,e.origin))return
    if(e.data?.seed!==current.next)return
    if(e.data.type==='drop-call:leave'){
      ask('Leave this duel?','<p>The match stays open on the bracket. Start it again with the same course.</p>','Leave duel',closeGame)
    }else if(e.data.type==='drop-call:finish'){
      let updated
      try{updated=kit.finish(current,deck,e.data.seed,e.data.results)}catch{return}
      current=updated
      closeGame()
    }
  })
  get('rules').onclick=()=>ask('How to run a cup','<p>Assign pilots A through H to eight players, in order. The highlighted pair shares a screen. The left player uses A, S, D or taps a pad. The right player uses J, K, L.</p><p>Pick the landing pad after following the arrows. A move past pad 3 wraps to 1. Lock in a double with W or I before the time expires. Each player has three boosts.</p><p>Win on points, then hits, then longest streak. On a tie, both pilots ready up for one extra call. The first pilot to press wins if right and concedes if wrong. Every full course allows 3,175 points. At the end, try different boosts with your actual calls. Only the original scores go to the bracket. The last pilot standing wins the cup.</p>','Got it')
  function reset(){
    ask('Start a new cup?','<p>This clears only the tournament on this device. Free play scores stay where they are.</p>','Start fresh',()=>{
      current=fresh((current.offset+1+Math.floor(Math.random()*(deck.length-1)))%deck.length)
      render()
    })
  }
  get('undo').onclick=()=>current.history.at(-1)?.sprint?ask('Undo the tiebreak?','<p>Restore the tied pair. Their full match will stay on record.</p>','Undo call',()=>{current=kit.undo(current,deck);render()}):ask('Undo the last duel?','<p>Return the last two pilots to their original course. Other match results stay saved.</p>','Undo duel',()=>{current=kit.undo(current,deck);render()})
  get('reset').onclick=reset
  get('launch').onclick=()=>current.pair?play():reset()
  render()
})()
