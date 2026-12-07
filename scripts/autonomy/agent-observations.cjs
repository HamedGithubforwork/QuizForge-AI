'use strict'
// Locators and measurements are NOT authenticated approval or merge evidence.
const SHA=/^[0-9a-f]{40}$/
const ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/
const ROLES=new Set(['coordinator','developer','investigator','reviewer','qa','security_privacy_engineer','ai_quality_engineer','performance_efficiency_engineer','release_reliability_engineer','ui_ux_engineer','data_integrity_engineer','merge_manager'])
const METRICS=['elapsedMs','inputTokens','cachedInputTokens','outputTokens','costMicros']
function exact(obj,keys) {
  if (!obj || typeof obj!=='object' || Array.isArray(obj) || Object.keys(obj).length!==keys.length || keys.some(k=>!Object.hasOwn(obj,k))) throw Error('Invalid observation fields')
}
function metric(n) {
  if (n===null) return null
  if (!Number.isSafeInteger(n)||n<0) throw Error('Invalid metric')
  return n
}
function summarizeUsage(records) {
  if (!Array.isArray(records)) throw Error('Expected observations')
  const ids=new Set(),byTask=new Map(),byRole=new Map()
  const init=()=>({attempts:0,failedAttempts:0,metrics:Object.fromEntries(METRICS.map(k=>[k,{knownTotal:0,unknownCount:0}]))})
  const total=init()
  for (const r of records) {
    exact(r,['attemptId','taskId','role','outcome',...METRICS])
    if (typeof r.attemptId!=='string'||!ID.test(r.attemptId)||typeof r.taskId!=='string'||!ID.test(r.taskId)||ids.has(r.attemptId)||!ROLES.has(r.role)||!['completed','failed','interrupted','unknown'].includes(r.outcome)) throw Error('Invalid or duplicate attempt')
    ids.add(r.attemptId)
    for (const k of METRICS) metric(r[k])
    if (r.inputTokens!==null&&r.cachedInputTokens!==null&&r.cachedInputTokens>r.inputTokens) throw Error('Cached tokens exceed input')
    if (!byTask.has(r.taskId)) byTask.set(r.taskId,init())
    if (!byRole.has(r.role)) byRole.set(r.role,init())
    for (const g of [total,byTask.get(r.taskId),byRole.get(r.role)]) {
      g.attempts++
      if (['failed','interrupted'].includes(r.outcome)) g.failedAttempts++
      for (const k of METRICS) {
        const m=g.metrics[k]
        if (r[k]===null) m.unknownCount++
        else {m.knownTotal+=r[k];if (!Number.isSafeInteger(m.knownTotal)) throw Error('Metric overflow')}
      }
    }
  }
  const finish=g=>({...g,metrics:Object.fromEntries(METRICS.map(k=>[k,{...g.metrics[k],total:g.metrics[k].unknownCount||!g.attempts?null:g.metrics[k].knownTotal}]))})
  return {total:finish(total),byTask:Object.fromEntries([...byTask].map(([k,v])=>[k,finish(v)])),byRole:Object.fromEntries([...byRole].map(([k,v])=>[k,finish(v)]))}
}
// One noninteractive invocation only. Failed/incomplete/multiple turns are unknown.
function parseCodexUsage(jsonl) {
  if (typeof jsonl!=='string'||jsonl.length>20000000) throw Error('Invalid or oversized trace')
  let completed=0,failed=false,usage=null
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue
    const event=JSON.parse(line)
    if (!event||typeof event.type!=='string') throw Error('Invalid trace event')
    if (event.type==='error'||event.type==='turn.failed') failed=true
    if (event.type==='turn.completed') {completed++;usage=event.usage}
  }
  const result={inputTokens:null,cachedInputTokens:null,outputTokens:null,costMicros:null}
  if (failed||completed!==1||!usage) return result
  result.inputTokens=metric(usage.input_tokens??null)
  result.cachedInputTokens=metric(usage.cached_input_tokens??null)
  result.outputTokens=metric(usage.output_tokens??null)
  if (result.inputTokens!==null&&result.cachedInputTokens!==null&&result.cachedInputTokens>result.inputTokens) throw Error('Cached tokens exceed input')
  return result
}
const SCOPE=['repository','headSha','baseSha','target','role']
function scope(r) {
  if (r.repository!=='HamedGithubforwork/QuizForge-AI'||typeof r.headSha!=='string'||typeof r.baseSha!=='string'||!SHA.test(r.headSha)||!SHA.test(r.baseSha)||r.target!=='main'||!ROLES.has(r.role)) throw Error('Invalid evidence scope')
}
function evidenceHints(records,query) {
  exact(query,SCOPE);scope(query)
  if (!Array.isArray(records)) throw Error('Expected evidence records')
  const ids=new Set(),matches=[]
  for (const r of records) {
    exact(r,[...SCOPE,'invocationId','outputRef','state']);scope(r)
    if (typeof r.invocationId!=='string'||!ID.test(r.invocationId)||ids.has(r.invocationId)||typeof r.outputRef!=='string'||!ID.test(r.outputRef)||!['completed','pending','failed'].includes(r.state)) throw Error('Invalid or duplicate evidence locator')
    ids.add(r.invocationId)
    if (SCOPE.every(k=>r[k]===query[k])) matches.push({...r})
  }
  return {trust:'UNVERIFIED_LOCATORS_ONLY',matches}
}
module.exports={summarizeUsage,parseCodexUsage,evidenceHints}
