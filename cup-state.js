(function (root, factory) {
  "use strict"
  const api=factory(typeof module==='object'&&module.exports?require('./engine.js'):root.DropCall)
  if(typeof module==="object"&&module.exports)module.exports=api
  else root.NightCup=api
})(globalThis,function(engine){
  "use strict"
  const NAMES=["Comet","Nova","Drift","Pulse","Orbit","Flare","Sol","Echo"]
  const order=[[0,1],[2,3],[4,5],[6,7],[8,9],[10,11],[12,13]]
  function validScore(p){
    if(!p||![p.score,p.hits,p.best].every(Number.isSafeInteger))return false
    if(p.hits<0||p.hits>10||p.best<0||p.best>p.hits||p.score%25!==0)return false
    if(!p.hits)return !p.score&&!p.best
    return p.best>=Math.ceil(p.hits/(11-p.hits))&&p.score>=p.hits*100&&p.score<=Math.min(3175,650*p.hits)
  }
  function compare([a,b]){
    const final=a.score-b.score||a.hits-b.hits||a.best-b.best
    return !final?null:final>0?0:1
  }
  // A simultaneous perfect game can tie on every metric. The next course
  // contributes one final route. A correct first call wins, a miss concedes.
  const sprintRoute=seed=>engine.buildCourse(seed).at(-1)
  function decide(code,{pilot,pad}={}){
    if(!Number.isInteger(pilot)||pilot<0||pilot>1||!Number.isInteger(pad)||pad<0||pad>2)throw Error("Invalid first call")
    const target=engine.trace(sprintRoute(code)).at(-1)
    return {pilot,pad,target}
  }
  function state(input,seeds){
    if(!input||!Number.isSafeInteger(input.offset)||input.offset<0||input.offset>=seeds.length||!Array.isArray(input.history)||input.history.length>600)throw Error("Bad tournament")
    const featured=NAMES.map((_,i)=>i)
    const draw=[]
    let ties=0
    const history=[]
    for(const row of input.history){
      if(!row||!Array.isArray(row.results)||row.results.length!==2||!row.results.every(validScore)||draw.length===7)throw Error("Bad match")
      const expected=seeds[(input.offset+history.length*29)%seeds.length]
      if(row.code!==expected)throw Error("Course changed")
      const ids=order[draw.length].map(i=>featured[i])
      const results=row.results.map(({score,hits,best})=>({score,hits,best}))
      let win=compare(results)
      let sprint
      if(Object.hasOwn(row,'sprint')){
        if(!ties||win!==null||!row.sprint)throw Error("No tied game")
        const prev=history.at(-1).results
        if(results.some((p,i)=>p.score!==prev[i].score||p.hits!==prev[i].hits||p.best!==prev[i].best))throw Error("Cannot change a tied score")
        sprint=decide(expected,row.sprint)
        win=sprint.target===sprint.pad?sprint.pilot:1-sprint.pilot
      }
      const record={ids,results,code:expected,win,game:draw.length,...(sprint?{sprint}:{})}
      history.push(record)
      if(win===null)ties++
      else {draw.push(record);featured.push(ids[win]);ties=0}
    }
    const bracket=order.map(pair=>pair.map(i=>featured[i]))
    return {history,bracket,draw,ties,index:draw.length,offset:input.offset,
      champion:featured[14],pair:bracket[draw.length],next:seeds[(input.offset+history.length*29)%seeds.length]}
  }
  function finish(current,seeds,code,results){
    if(!current.pair||code!==current.next)throw Error("Round is no longer current")
    return state({offset:current.offset,history:current.history.concat({code,results})},seeds)
  }
  function sprint(current,seeds,code,pilot,pad){
    if(!current.ties||!current.pair||code!==current.next)throw Error("No open draw")
    const entry={code,results:current.history.at(-1).results,sprint:decide(code,{pilot,pad})}
    return state({offset:current.offset,history:current.history.concat(entry)},seeds)
  }
  function undo(current,seeds){
    return state({offset:current.offset,history:current.history.slice(0,-1)},seeds)
  }
  function save(current){
    return JSON.stringify({offset:current.offset,history:current.history.map(({code,results,sprint})=>({code,results,...(sprint?{sprint:{pilot:sprint.pilot,pad:sprint.pad}}:{})}))})
  }
  return {NAMES,state,finish,undo,save,sprint,sprintRoute}
})

