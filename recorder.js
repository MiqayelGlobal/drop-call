(function(root,factory){
  "use strict"
  const api=factory()
  if(typeof module==='object'&&module.exports)module.exports=api
  else root.FlightRecorder=api
})(globalThis,function(){
  "use strict"
  function rounds(game,pilot){
    if(game.phase!=='over'||game.history.length!==10||!Number.isInteger(pilot)||!game.pilots[pilot])throw Error('Finish a run first')
    return game.history.map(({calls,target,path},index)=>{
      const {pick,boosted,hit,bonus}=calls[pilot]
      const {cargo,wind}=game.course[index]
      return Object.freeze({index,pick,boosted,hit,bonus,cargo,target,start:path[0],
        wind:wind.map(n=>n<0?'←':'→').join(' '),value:hit?cargo+bonus:0})
    })
  }
  function optimal(data){
    return data.filter(d=>d.value>0).sort((a,b)=>b.value-a.value||a.index-b.index)
      .slice(0,3).map(d=>d.index)
  }
  function estimate(data,boosts){
    if(!Array.isArray(boosts)||boosts.length>3||new Set(boosts).size!==boosts.length||
      boosts.some(i=>!Number.isInteger(i)||data[i]?.pick==null))throw Error('Choose up to three different calls you made')
    return data.reduce((sum,d)=>sum+d.value*(boosts.includes(d.index)?2:1),0)
  }
  function turn(data,boosts,i){
    const next=boosts.includes(i)?boosts.filter(b=>b!==i):boosts.concat(i)
    estimate(data,next)
    return next
  }
  // Change one missed landing, preserving only the doubles actually spent.
  // Recompute the full streak so later effects and tiebreaks remain visible.
  function saveOne(data,fix){
    if(fix===undefined){
      let best=null
      for(const d of data){
        if(d.hit)continue
        const result=saveOne(data,d.index)
        if(!best||result.score>best.score)best=result
      }
      return best
    }
    if(!Number.isInteger(fix)||!data[fix]||data[fix].hit)throw Error('Select a miss or a pass')
    let score=0,best=0,streak=0,hits=0
    const gains=data.map((d,i)=>{
      const hit=i===fix||d.hit
      const factor=d.boosted?2:1
      const next=hit?(d.cargo+25*Math.min(3,streak))*factor:0
      streak=hit?streak+1:0
      hits+=Number(hit)
      best=Math.max(streak,best)
      score+=next
      return next-d.value*factor
    })
    return {index:fix,score,hits,best,gains,direct:gains[fix],later:gains.slice(fix+1).reduce((a,b)=>a+b,0)}
  }
  function compare(a,b,cup){
    return Math.sign(a.score-b.score||(cup&&(a.hits-b.hits||a.best-b.best))||0)
  }
  // With landings fixed the streak bonuses are fixed too. The best k changes
  // assign k unused hits in descending value, spending spares before replacing
  // the k cheapest active doubles. A non-positive next gain cannot help.
  function comeback(data,other,cup){
    const active=data.filter(d=>d.boosted).sort((a,b)=>a.value-b.value||a.index-b.index)
    const choices=data.filter(d=>d.hit&&!d.boosted).sort((a,b)=>b.value-a.value||a.index-b.index)
    const boosts=active.map(d=>d.index),moves=[]
    let hits=0,best=0,streak=0
    for(const d of data){
      streak=d.hit?streak+1:0
      hits+=Number(d.hit)
      best=Math.max(best,streak)
    }
    let score=estimate(data,boosts)
    const ahead=()=>compare({score,hits,best},other,cup)>0
    for(const d of choices){
      if(ahead()||moves.length===3)break
      const out=boosts.length===3?active.shift():null
      const gain=d.value-(out?.value??0)
      if(gain<=0)break
      if(out)boosts.splice(boosts.indexOf(out.index),1)
      boosts.push(d.index)
      moves.push({from:out?.index??null,to:d.index,gain})
      score+=gain
    }
    return {win:ahead(),score,boosts,moves}
  }
  // Replay two independent plans against each other. Keep the official
  // tiebreak at the finish only. Level scores never create a lead change.
  function race(data,plans,cup){
    const sides=data.map((side,p)=>{
      estimate(side,plans[p])
      let hits=0,best=0,streak=0
      for(const d of side){
        hits+=Number(d.hit)
        streak=d.hit?streak+1:0
        best=Math.max(best,streak)
      }
      return {score:0,hits,best}
    })
    let leader=0,changes=0,biggest=0,swing=-1
    const turns=data[0].map((_,i)=>{
      const gain=sides.map((side,p)=>{
        const value=data[p][i].value*(plans[p].includes(i)?2:1)
        side.score+=value
        return value
      })
      const score=sides.map(s=>s.score)
      const margin=score[0]-score[1],change=gain[0]-gain[1]
      if(Math.abs(change)>swing){biggest=i;swing=Math.abs(change)}
      const next=Math.sign(margin)
      if(next&&leader&&leader!==next)changes++
      if(next)leader=next
      return {score,margin,change,gain}
    })
    return {turns,changes,biggest,result:compare(sides[0],sides[1],cup)}
  }
  // Boosting a miss is legal. Include it and the empty plan exactly once.
  function replies(mine,rival,boosts,cup){
    const best=optimal(rival),count={win:0,tie:0,loss:0}
    function visit(plan,start){
      const d=race([mine,rival],[boosts,plan],cup).result
      count[d>0?'win':d<0?'loss':'tie']++
      if(plan.length===3)return
      for(let i=start;i<rival.length;i++)if(rival[i].pick!==null)visit([...plan,i],i+1)
    }
    visit([],0)
    return {count,best}
  }
  function acceptOrigin(where,origin){
    return where.protocol==='file:'?origin==='null'||origin==='file://':origin===where.origin
  }
  // Rehearse boost choices on a copy of the finished calls. No match object is modified.
  function review(game,cup,names){
    const $=id=>document.getElementById(id)
    const pane=$('recorder')
    const options=game.pilots.map((_,p)=>rounds(game,p))
    const baseline=options.map(data=>data.filter(d=>d.boosted).map(d=>d.index))
    const trials=baseline.slice()
    let player=0
    const side=p=>names?.[p]||('Player '+(p+1))
    $('switchP1').textContent=side(0)
    $('switchP2').textContent=side(1)
    const fmt=n=>n.toLocaleString('en-US')
    const guesses=[]
    function challenge(p){
      const box=$('coach')
      box.hidden=game.pilots.length!==2
      if(box.hidden)return
      // Challenge the trailing pilot. If tied, either side can try independently.
      const who=compare(game.pilots[p],game.pilots[1-p],cup)>0?1-p:p
      const mine=game.pilots[who],rival=game.pilots[1-who]
      const solution=comeback(options[who],rival,cup)
      const answer=solution.win?solution.moves.length:0
      const count=solution.moves.length
      const gap=rival.score-mine.score
      const lostOnTie=gap===0&&compare(mine,rival,cup)<0
      $('coachLead').textContent=side(who)+(gap?' trails by '+fmt(gap):lostOnTie?' lost on tiebreak':' is tied')
      $('coachTitle').textContent='Fewest moves for '+side(who)+' to win?'
      const choices=[...$('guess').children]
      function reveal(){
        const guess=guesses[who]
        const locked=guess!==undefined
        for(const b of choices){
          const chosen=locked&&Number(b.value)===guess
          b.setAttribute('aria-pressed',String(chosen))
          b.setAttribute('aria-disabled',String(locked))
          b.classList.toggle('wrong',chosen&&guess!==answer)
          b.classList.toggle('answer',locked&&Number(b.value)===answer)
        }
        const verdict=compare({...mine,score:solution.score},rival,cup)
        const diff=solution.score-rival.score
        const moves=count===1?'1 move':count+' moves'
        const outcome=solution.win?moves+' to win':'No winning move'
        $('coachResult').textContent=locked?(guess===answer?'Correct! ':'Answer · ')+outcome:''
        $('coachRoute').textContent=locked?solution.moves.map(m=>
          (m.from===null?'Spare':'Drop '+(m.from+1))+' → drop '+(m.to+1)+'  +'+fmt(m.gain)).join('\n'):''
        const effect=diff>0?'wins by '+fmt(diff):diff<0?'still trails by '+fmt(-diff):
          verdict>0?'wins on tiebreak':verdict<0?'loses on tiebreak':'ties the opponent'
        $('coachMargin').textContent=locked?side(who)+' scores '+fmt(solution.score)+' and '+effect+
          (solution.win?'.':'. Even the best doubles fall short of a win.'):''
        $('studyPlan').hidden=!locked||count===0
        $('studyPlan').textContent='Try '+side(who)+'’s plan ↓'
      }
      choices.forEach(b=>b.onclick=()=>{
        if(guesses[who]!==undefined)return
        guesses[who]=Number(b.value)
        reveal()
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          $('coachAnswer').animate([{transform:'translateY(4px)',opacity:0},{transform:'none',opacity:1}],{duration:165})
      })
      $('studyPlan').onclick=()=>{
        trials[who]=solution.boosts.slice()
        setPlayer(who)
        $('verdict').focus({preventScroll:true})
        $('verdict').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }
      reveal()
    }
    const setPlayer=p=>{
      player=p
      challenge(p)
      $('switchP1').setAttribute('aria-pressed',String(p===0))
      $('switchP2').setAttribute('aria-pressed',String(p===1))
      const data=options[p]
      const saved=saveOne(data)
      const view=$('saveView')
      view.hidden=!saved
      if(saved){
        const missed=data.filter(d=>!d.hit)
        const show=recovery=>{
          const i=recovery.index
          const gameOver=game.pilots[1-p]
          const call=data[i]
          const verdict=gameOver?compare(recovery,gameOver,cup):0
          $('saveTitle').textContent=(i===saved.index?'Biggest swing':'Try again')+' · Drop '+(i+1)+' · +'+fmt(recovery.direct+recovery.later)
          $('saveProof').textContent=(call.pick===null?'A pass':'Pad '+(call.pick+1))+' → pad '+(call.target+1)+
            '. +'+recovery.direct+' on this drop, +'+recovery.later+' from later streaks. '+side(p)+' would score '+fmt(recovery.score)+
            (gameOver?(verdict>0?' and win':verdict<0?' and lose':' and tie')+' against '+side(1-p)+'’s real score':'')+'.'
          for(const opt of $('misses').children)opt.setAttribute('aria-pressed',String(Number(opt.value)===i))
        }
        $('misses').replaceChildren(...missed.map(d=>{
          const b=document.createElement('button')
          b.type='button'
          b.textContent=String(d.index+1)
          b.value=String(d.index)
          b.setAttribute('aria-label','Correct drop '+(d.index+1))
          b.onclick=()=>show(saveOne(data,d.index))
          return b
        }))
        show(saved)
      }
      $('cards').innerHTML=data.map(d=>
        '<button type="button" data-drop="'+d.index+'"'+(d.pick===null?' disabled':'')+'>'+
        '<small>Drop '+String(d.index+1).padStart(2,'0')+'</small><em>'+(d.pick===null?'Pass':d.hit?'Hit':'Miss')+'</em>'+
        '<strong></strong><i>×2</i></button>').join('')
      const cards=[...$('cards').children]
      const explain=i=>{
        const d=data[i]
        const note='Drop '+(i+1)+' · From '+(d.start+1)+'  '+d.wind+'  landed on '+(d.target+1)
        $('routeNote').textContent=note+' · '+(d.pick===null?'No call':('Your call '+(d.pick+1)))+
          (d.hit?' · '+d.cargo+' cargo + '+d.bonus+' streak':'')+(d.boosted?' · Boost used in play':'')
      }
      cards.forEach((el,i)=>{
        el.onfocus=el.onpointerenter=()=>explain(i)
        el.onclick=()=>{
          explain(i)
          if(!trials[p].includes(i)&&trials[p].length===3){
            $('boostTip').textContent='All three boosts are on. Tap a highlighted drop first to free one.'
            return
          }
          trials[p]=turn(data,trials[p],i)
          render()
        }
      })
      explain(data.find(d=>d.pick!==null)?.index??0)
      render()
    }
    let cursor=null
    function drawRace(){
      $('dualTrace').hidden=options.length!==2
      if($('dualTrace').hidden)return
      const rival=1-player
      const {count,best}=replies(options[player],options[rival],trials[player],cup)
      const n=count.win+count.tie+count.loss
      $('replyName').textContent=side(player)+' beats '+count.win+' of '+n+' rival '+(n===1?'plan':'plans')
      $('replyKey').textContent=count.win+' won  ·  '+count.tie+' tied  ·  '+count.loss+' lost'
      for(const [i,v] of Object.values(count).entries())$('replyBar').children[i].style.width=(100*v/n)+'%'
      $('replyHint').textContent='Fixed calls. Every legal boost plan for '+side(rival)+', even wasted boosts. Counts do not predict odds.'
      $('replyTry').textContent='Face '+side(rival)+' at full strength'
      $('replyTry').onclick=()=>{
        trials[rival]=[...best]
        cursor=null
        render()
        $('raceFinal').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }
      $('replyProof').textContent='Best reply · '+(best.length?'double '+best.map(i=>i+1).join(', '):'no boost needed')+' · '+fmt(estimate(options[rival],best))+' pts'
      const view=race(options,trials,cup)
      const lead=view.turns.at(-1).margin
      const last=view.turns.at(-1).score
      const who=view.result>0?side(0):side(1)
      const verdict=view.result===0?'Draw':who+(lead?' wins by '+fmt(Math.abs(lead)):' wins on tiebreak')
      $('raceTitle').textContent=verdict
      $('raceKey').textContent='↑ '+side(0)+'   ·   ↓ '+side(1)
      $('raceLine').textContent=side(0)+' '+fmt(last[0])+'  ·  '+side(1)+' '+fmt(last[1])+'  ·  '+view.changes+' lead change'+(view.changes===1?'':'s')
      const scale=Math.max(1,...view.turns.map(t=>Math.abs(t.margin)))
      const here=cursor??view.biggest
      for(const [i,bar] of [...$('racePlot').children].entries()){
        const margin=view.turns[i].margin
        bar.className=(margin>0?'first':margin<0?'second':'even')+(i===here?' chosen':'')
        bar.firstElementChild.style.height=(margin?Math.max(4,Math.round(Math.abs(margin)*30/scale)):2)+'px'
      }
      const selected=view.turns[here]
      $('raceStep').textContent='Drop '+(here+1)+(here===view.biggest&&selected.change?' · biggest swing':'')
      $('raceScore').textContent=side(0)+' +'+fmt(selected.gain[0])+'  ·  '+side(1)+' +'+fmt(selected.gain[1])+
        (selected.margin?'  ·  '+side(selected.margin>0?0:1)+' leads by '+fmt(Math.abs(selected.margin)):'  ·  level')
      $('raceJump').textContent=view.turns[view.biggest].change?'Biggest swing':'First drop'
      $('racePrev').onclick=()=>{cursor=(here+9)%10;drawRace()}
      $('raceNext').onclick=()=>{cursor=(here+1)%10;drawRace()}
      $('raceJump').onclick=()=>{cursor=null;drawRace()}
      $('raceClear').onclick=()=>{cursor=null;trials.splice(0,2,...baseline);render()}
      if(pane.open&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        $('raceDetail').getAnimations().forEach(a=>a.cancel())
        $('raceDetail').animate([{transform:'translateY(3px)',opacity:.75},{transform:'none',opacity:1}],{duration:160})
      }
    }
    function render(){
      drawRace()
      const data=options[player], boosts=trials[player]
      const score=estimate(data,boosts), actual=game.pilots[player].score, diff=score-actual
      const best=estimate(data,optimal(data))
      const other=game.pilots[1-player]
      $('actual').textContent=fmt(actual)
      $('adjusted').textContent=fmt(score)
      $('swing').textContent=(diff>0?'+':'')+fmt(diff)+' pts'
      $('swing').classList.toggle('below',diff<0)
      $('boostTip').textContent=(3-boosts.length)+' of 3 boosts left · '+(boosts.length===3?'Remove one before moving it.':'Tap a drop to switch a boost on or off.')
      $('hindsight').textContent='Best possible on these calls · '+fmt(best)
      if(other){
        const verdict=compare({...game.pilots[player],score},other,cup)
        $('verdict').textContent=side(player)+(verdict>0?' would win':verdict<0?' would lose':' would tie')+' against '+side(1-player)+'’s original '+fmt(other.score)+
          (score===other.score&&verdict?' on tiebreak':'')+'.'
      }else $('verdict').textContent=diff===0?'Same score as your run.':(diff>0?'Higher':'Lower')+' than your run.'
      for(const [i,el] of Array.from($('cards').children).entries()){
        const d=data[i],active=boosts.includes(i)
        el.setAttribute('aria-pressed',String(active))
        el.setAttribute('aria-label','Drop '+(i+1)+', '+(d.pick===null?'no call':d.hit?'hit':'miss')+', '+(active?'double':'single')+', '+d.value*(active?2:1)+' points')
        el.querySelector('strong').textContent='+'+(d.value*(active?2:1))
      }
      if(pane.open&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        $('adjusted').getAnimations().forEach(anim=>anim.cancel())
        $('adjusted').animate([{transform:'translateY(3px)',opacity:.56},{transform:'none',opacity:1}],{duration:145})
      }
    }
    $('recSwitch').hidden=game.pilots.length<2
    $('switchP1').onclick=()=>setPlayer(0)
    $('switchP2').onclick=()=>setPlayer(1)
    $('ideal').onclick=()=>{trials[player]=optimal(options[player]);render()}
    $('restore').onclick=()=>{trials[player]=baseline[player];render()}
    $('closeRecord').onclick=()=>pane.close()
    setPlayer(0)
    pane.showModal()
    pane.scrollTop=0
    $('closeRecord').focus({preventScroll:true})
  }
  return {replies,race,comeback,saveOne,turn,rounds,optimal,estimate,compare,acceptOrigin,review}
})
