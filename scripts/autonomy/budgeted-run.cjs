'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const queue = require('./batch-task-queue.cjs')

function fields(v, keys) {
  if (!v || typeof v !== 'object' || Array.isArray(v) ||
      Object.keys(v).length !== keys.length || keys.some(k => !Object.hasOwn(v,k))) throw Error('Invalid budget record')
}
const positive = n => Number.isSafeInteger(n) && n > 0
function validate(run) {
  fields(run, ['version','batch','limitUnits','estimates','reservations'])
  if (run.version !== 1 || !positive(run.limitUnits) ||
      !Array.isArray(run.estimates) || !Array.isArray(run.reservations)) throw Error('Invalid budget')
  queue.selectTasks(run.batch)
  const ids = new Set(run.batch.tasks.map(t => t.id)), estimates = new Map(), attempts = new Map()
  for (const e of run.estimates) {
    fields(e,['taskId','value','units'])
    if (!ids.has(e.taskId) || estimates.has(e.taskId) || !positive(e.value) || !positive(e.units)) throw Error('Invalid or duplicate estimate')
    estimates.set(e.taskId,e)
  }
  let remaining = run.limitUnits
  for (const r of run.reservations) {
    fields(r,['taskId','attempt','units'])
    if (!estimates.has(r.taskId) || r.units !== estimates.get(r.taskId).units ||
        r.attempt !== (attempts.get(r.taskId)||0)+1 || r.units > remaining) throw Error('Invalid reservation or budget exceeded')
    remaining -= r.units
    attempts.set(r.taskId,r.attempt)
  }
  for (const task of run.batch.tasks) if (task.status !== 'queued' && !attempts.has(task.id)) throw Error('Missing reservation')
  return { estimates, attempts, remaining }
}
function createRun(batch,limitUnits,estimates) {
  if (batch.tasks.some(t => t.status !== 'queued' || t.pr || t.worktreePath)) throw Error('Start with a fresh batch')
  const run = structuredClone({version:1,batch,limitUnits,estimates,reservations:[]})
  validate(run)
  return run
}
// Estimated units are NOT provider-enforced limits or authorization.
function selectRun(run,observations={}) {
  const next = structuredClone(run)
  const {estimates,attempts,remaining:initialRemaining} = validate(next)
  let remaining = initialRemaining
  const order = next.batch.tasks.map(t => t.id), limit = next.batch.max_parallel, selected = []
  const rank = (a,b) => {
    const x=estimates.get(a.id), y=estimates.get(b.id)
    const diff=BigInt(y.value)*BigInt(x.units)-BigInt(x.value)*BigInt(y.units)
    return diff<0n?-1:diff>0n?1:a.id<b.id?-1:a.id>b.id?1:0
  }
  while (true) {
    const running=next.batch.tasks.filter(t=>t.status==='running').length
    if (running>=limit) break
    const affordable=next.batch.tasks.filter(t=>t.status==='queued' && estimates.has(t.id) && estimates.get(t.id).units<=remaining).sort(rank)
    if (!affordable.length) break
    const ids=new Set(affordable.map(t=>t.id))
    const trial={...next.batch,max_parallel:running+1,tasks:[...affordable,...next.batch.tasks.filter(t=>!ids.has(t.id))]}
    // Existing queue alone decides dependency and path eligibility.
    const choice=queue.selectTasks(trial,observations), id=choice.taskIds[0]
    if (!id || !ids.has(id)) break
    const units=estimates.get(id).units, attempt=(attempts.get(id)||0)+1
    attempts.set(id,attempt)
    next.reservations.push({taskId:id,attempt,units})
    remaining-=units
    selected.push(id)
    const byId=new Map(choice.batch.tasks.map(t=>[t.id,t]))
    next.batch={...choice.batch,max_parallel:limit,tasks:order.map(id=>byId.get(id))}
  }
  validate(next)
  const possible=queue.selectTasks(next.batch,observations)
  return {run:next,taskIds:selected,remainingUnits:remaining,
    budgetOrEstimateBlocked:possible.taskIds.length>0 && selected.length===0}
}
function transition(run,operation) {
  validate(run)
  const next={...structuredClone(run),batch:operation(run.batch)}
  validate(next)
  return next
}
const recordRunTask=(run,id,status,pr=null)=>transition(run,b=>queue.recordTask(b,id,status,pr))
const recordRunWorktree=(run,id,location)=>transition(run,b=>queue.recordWorktree(b,id,location))
const rejectRunClosedPr=(run,id,observation)=>transition(run,b=>queue.rejectClosedPr(b,id,observation))
// One Coordinator owns the private run file. Atomic replacement is not a
// multi-writer lock. Persist reservations BEFORE dispatch. Never auto-refund.
async function saveRun(file,run) {
  validate(run)
  const target=path.resolve(file), temp=target+'.'+randomUUID()+'.tmp'
  try {
    await fs.writeFile(temp,JSON.stringify(run,null,2)+'\n',{flag:'wx',mode:0o600})
    await fs.rename(temp,target)
  } finally { await fs.rm(temp,{force:true}) }
}
async function loadRun(file) {
  const run=JSON.parse(await fs.readFile(file,'utf8'))
  validate(run)
  return run
}
module.exports={createRun,selectRun,recordRunTask,recordRunWorktree,rejectRunClosedPr,saveRun,loadRun}
