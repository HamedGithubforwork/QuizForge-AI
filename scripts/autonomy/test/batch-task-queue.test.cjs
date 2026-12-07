'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const queue = require('../batch-task-queue.cjs')
const integration = require('../integration-coordinator.cjs')

const mainSha = 'a'.repeat(40)
const pr = { repository: 'HamedGithubforwork/QuizForge-AI', number: 10, headSha: 'b'.repeat(40), target: 'main' }
const merge = { ...pr, taskId: 'first', mainSha, mergeSha: 'c'.repeat(40), merged: true, ancestorOfMain: true }
const task = (id, paths, depends_on = []) => ({ id, request: id, paths, depends_on })
const create = tasks => queue.createBatch({ batch: 'sample', max_parallel: 2, tasks })

test('independent work starts in input order within the limit', () => {
  const batch = create([task('first', ['docs/**']), task('second', ['app/file.js']), task('third', ['e2e/**'])])
  const result = queue.selectTasks(batch)
  assert.deepEqual(result.taskIds, ['first', 'second'])
  assert.deepEqual(queue.selectTasks(result.batch).taskIds, [])
  const blocked = queue.recordTask(result.batch, 'first', 'blocked')
  assert.deepEqual(queue.selectTasks(blocked).taskIds, ['third'])
})

test('overlapping directory and file paths serialize across case differences', () => {
  const batch = create([task('first', ['Docs/**']), task('second', ['docs/a.md']), task('third', ['docs-other/a.md'])])
  const result = queue.selectTasks(batch)
  assert.deepEqual(result.taskIds, ['first', 'third'])
  const ready = queue.recordTask(result.batch, 'first', 'awaiting_merge', pr)
  assert.deepEqual(queue.selectTasks(ready).taskIds, [])
  assert.deepEqual(queue.selectTasks(ready, { mainSha, merges: [merge] }).taskIds, ['second'])
})

test('merge-dependent work requires fresh matching live evidence', () => {
  const batch = create([task('first', ['docs/**']), task('child', ['e2e/**'], ['first'])])
  const { batch: running } = queue.selectTasks(batch)
  const ready = queue.recordTask(running, 'first', 'awaiting_merge', pr)
  assert.deepEqual(queue.selectTasks(ready).taskIds, [])
  for (const change of [{ headSha: mainSha }, { mainSha: merge.mergeSha }, { ancestorOfMain: false }]) {
    assert.throws(() => queue.selectTasks(ready, { mainSha, merges: [{ ...merge, ...change }] }), /scope/)
  }
  assert.deepEqual(queue.selectTasks(ready, { mainSha, merges: [merge] }).taskIds, ['child'])
  assert.deepEqual(queue.selectTasks(ready).taskIds, [])
})

test('restart preserves reservations and uses the existing per-task checkpoint', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'qf-batch-'))
  t.after(async () => {
    for (const name of ['batch.json', 'task.json']) await fs.rm(path.join(dir, name), { force: true })
    await fs.rmdir(dir)
  })
  const file = path.join(dir, 'batch.json')
  const lane = path.join(dir, 'task.json')
  const { batch } = queue.selectTasks(create([task('first', ['docs/**']), task('second', ['docs/a.md'])]))
  const locationBeforeCrash = queue.taskLocation(batch, 'first')
  await queue.saveBatch(file, batch)
  // Simulate a restart after reservation but before checkpoint or worktree creation.
  const interrupted = await queue.loadBatch(file)
  assert.deepEqual(queue.taskLocation(interrupted, 'first'), locationBeforeCrash)
  assert.deepEqual(queue.selectTasks(interrupted).taskIds, [])
  await assert.rejects(fs.access(lane), { code: 'ENOENT' })
  const checkpoint = queue.taskCheckpoint(batch, 'first')
  await integration.saveCheckpoint(lane, checkpoint)
  const resumed = await queue.loadBatch(file)
  assert.deepEqual(resumed, batch)
  assert.deepEqual(queue.selectTasks(resumed).taskIds, [])
  assert.equal((await integration.loadCheckpoint(lane)).tasks[0].id, 'first')
  await queue.saveBatch(file, queue.recordTask(resumed, 'first', 'blocked'))
  assert.deepEqual(queue.selectTasks(await queue.loadBatch(file)).taskIds, ['second'])
})

test('completion is derived rather than persisted as merge proof', () => {
  const { batch } = queue.selectTasks(create([task('first', ['docs/**'])]))
  const ready = queue.recordTask(batch, 'first', 'awaiting_merge', pr)
  const result = queue.selectTasks(ready, { mainSha, merges: [merge] })
  assert.equal(result.statuses.first, 'completed')
  assert.equal(result.complete, true)
  assert.equal(queue.selectTasks(result.batch).complete, false)
})

test('blocked published work retains PR identity and path ownership', () => {
  const { batch } = queue.selectTasks(create([
    task('first', ['docs/**']), task('second', ['e2e/**']), task('third', ['docs/a.md']),
  ]))
  const ready = queue.recordTask(batch, 'first', 'awaiting_merge', pr)
  assert.throws(() => queue.recordTask(ready, 'second', 'awaiting_merge', pr), /belongs/)
  const blocked = queue.recordTask(ready, 'first', 'blocked')
  assert.deepEqual(blocked.tasks[0].pr, pr)
  assert.deepEqual(queue.selectTasks(blocked).taskIds, [])
  assert.throws(() => queue.recordTask(blocked, 'first', 'queued'), /transition/)
  assert.throws(() => queue.recordTask(blocked, 'first', 'awaiting_merge', { ...pr, number: 11 }), /replace/)
  const resumed = queue.recordTask(blocked, 'first', 'awaiting_merge')
  assert.deepEqual(queue.selectTasks(resumed, { mainSha, merges: [merge] }).taskIds, ['third'])
})

test('invalid definitions are rejected', () => {
  assert.throws(() => create([task('first', ['../docs'])]), /relative/)
  assert.throws(() => create([task('first', ['docs'], ['second']), task('second', ['e2e'], ['first'])]), /cycl/i)
  assert.throws(() => create([task('first', ['docs'], ['missing'])]), /depend/i)
})

test('fresh closed-unmerged evidence releases paths while preserving PR identity', () => {
  const { batch } = queue.selectTasks(create([
    task('first', ['docs/**']), task('overlap', ['docs/a.md']), task('child', ['e2e/**'], ['first']),
  ]))
  const ready = queue.recordTask(batch, 'first', 'awaiting_merge', pr)
  const blocked = queue.recordTask(ready, 'first', 'blocked')
  const closed = { ...pr, state: 'closed', merged: false }
  for (const state of [ready, blocked]) {
    assert.throws(() => queue.rejectClosedPr(state, 'first', { ...closed, merged: true }), /unmerged/)
    assert.throws(() => queue.rejectClosedPr(state, 'first', { ...closed, headSha: mainSha }), /associated/)
    const rejected = queue.rejectClosedPr(state, 'first', closed)
    assert.deepEqual(rejected.tasks[0].pr, pr)
    const selection = queue.selectTasks(rejected)
    assert.deepEqual(selection.taskIds, ['overlap'])
    assert.throws(() => queue.recordTask(selection.batch, 'overlap', 'awaiting_merge', pr), /belongs/)
  }
})

test('restart distinguishes reserved, created, present, and missing actual worktrees', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'qf-worktree-record-'))
  const file = path.join(dir, 'batch.json')
  t.after(async () => {
    await fs.rm(file, { force: true })
    await fs.rmdir(dir)
  })
  const { batch } = queue.selectTasks(create([task('first', ['docs/**']), task('second', ['e2e/**'])]))
  const actual = path.join(dir, 'host-chosen-worktree')
  await queue.saveBatch(file, batch)
  const reserved = await queue.loadBatch(file)
  assert.equal(queue.recoverWorktree(reserved, 'first').state, 'before_creation')
  assert.equal(queue.recoverWorktree(reserved, 'first', actual).state, 'unrecorded')
  const recorded = queue.recordWorktree(reserved, 'first', actual)
  await queue.saveBatch(file, recorded)
  const resumed = await queue.loadBatch(file)
  assert.equal(queue.taskLocation(resumed, 'first').worktreePath, actual)
  assert.equal(queue.recoverWorktree(resumed, 'first', actual).state, 'present')
  assert.equal(queue.recoverWorktree(resumed, 'first').state, 'missing')
  assert.equal(queue.recoverWorktree(resumed, 'first', path.join(dir, 'other')).state, 'moved')
  assert.throws(() => queue.recordWorktree(resumed, 'first', path.join(dir, 'other')), /already recorded/)
  assert.throws(() => queue.recordWorktree(resumed, 'second', actual), /belongs/)
  assert.throws(() => queue.recordWorktree(resumed, 'second', 'relative-path'), /absolute/)
  assert.deepEqual(queue.selectTasks(resumed).taskIds, [])
})


const budgeted = require('../budgeted-run.cjs')
const observed = require('../agent-observations.cjs')
test('budget ranks value without bypassing path or dependency gates', () => {
  const batch=create([task('first',['docs/**']),task('second',['docs/a.md']),task('third',['e2e/**'],['first']),task('fourth',['backend/**'])])
  const run=budgeted.createRun(batch,6,[{taskId:'first',value:2,units:4},{taskId:'second',value:10,units:3},{taskId:'third',value:99,units:1},{taskId:'fourth',value:2,units:4}])
  const next=budgeted.selectRun(run)
  assert.deepEqual(next.taskIds,['second'])
  assert.equal(next.remainingUnits,3)
  assert.equal(run.reservations.length,0)
  assert.equal(next.run.batch.max_parallel,2)
  assert.deepEqual(next.run.batch.tasks.map(t=>t.id),batch.tasks.map(t=>t.id))
  assert.equal(budgeted.selectRun(next.run).budgetOrEstimateBlocked,true)
})
test('budget persists running reservations and charges another attempt',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qf-budget-'))
  t.after(()=>fs.rm(dir,{recursive:true,force:true}))
  const file=path.join(dir,'run.json')
  const run=budgeted.createRun(create([task('first',['docs/**'])]),4,[{taskId:'first',value:2,units:2}])
  const selected=budgeted.selectRun(run).run
  await budgeted.saveRun(file,selected)
  const recovered=await budgeted.loadRun(file)
  assert.deepEqual(budgeted.selectRun(recovered).taskIds,[])
  const retried=budgeted.recordRunTask(budgeted.recordRunTask(recovered,'first','blocked'),'first','queued')
  const second=budgeted.selectRun(retried)
  assert.deepEqual(second.run.reservations.map(r=>r.attempt),[1,2])
  assert.equal(second.remainingUnits,0)
  const again=budgeted.recordRunTask(budgeted.recordRunTask(second.run,'first','blocked'),'first','queued')
  assert.deepEqual(budgeted.selectRun(again).taskIds,[])
  assert.throws(()=>budgeted.selectRun({...second.run,limitUnits:1}),/budget/)
})
test('budgeted selection does not release merge dependency without live observations',()=>{
  const run=budgeted.createRun(create([task('first',['docs/**']),task('child',['e2e/**'],['first'])]),4,[{taskId:'first',value:1,units:1},{taskId:'child',value:8,units:1}])
  const selected=budgeted.selectRun(run)
  assert.deepEqual(selected.taskIds,['first'])
  const ready=budgeted.recordRunTask(selected.run,'first','awaiting_merge',pr)
  assert.deepEqual(budgeted.selectRun(ready).taskIds,[])
  assert.deepEqual(budgeted.selectRun(ready,{mainSha,merges:[merge]}).taskIds,['child'])
})
test('unknown usage stays unknown and duplicate attempts fail',()=>{
  const one={attemptId:'a',taskId:'first',role:'reviewer',outcome:'completed',elapsedMs:100,inputTokens:20,cachedInputTokens:5,outputTokens:4,costMicros:null}
  const two={...one,attemptId:'b',outcome:'interrupted',inputTokens:null,cachedInputTokens:null}
  const result=observed.summarizeUsage([one,two])
  assert.deepEqual(result.total.metrics.inputTokens,{knownTotal:20,unknownCount:1,total:null})
  assert.equal(result.total.metrics.elapsedMs.total,200)
  assert.equal(result.total.metrics.costMicros.total,null)
  assert.equal(result.byRole.reviewer.failedAttempts,1)
  assert.throws(()=>observed.summarizeUsage([one,one]),/duplicate/)
  assert.throws(()=>observed.summarizeUsage([{...one,cachedInputTokens:21}]),/Cached/)
})
test('CLI parser does not assume interrupted or multiple turns are complete',()=>{
  const turn=JSON.stringify({type:'turn.completed',usage:{input_tokens:20,cached_input_tokens:5,output_tokens:4}})
  assert.deepEqual(observed.parseCodexUsage(turn),{inputTokens:20,cachedInputTokens:5,outputTokens:4,costMicros:null})
  assert.equal(observed.parseCodexUsage(turn+'\n'+turn).inputTokens,null)
  assert.equal(observed.parseCodexUsage(turn+'\n{"type":"turn.failed"}').inputTokens,null)
  assert.throws(()=>observed.parseCodexUsage('{'))
})
test('evidence lookup is advisory and exact-revision only',()=>{
  const scope={repository:pr.repository,headSha:pr.headSha,baseSha:mainSha,target:'main',role:'reviewer'}
  const record={...scope,invocationId:'thread-1',outputRef:'result-1',state:'completed'}
  const match=observed.evidenceHints([record],scope)
  assert.equal(match.trust,'UNVERIFIED_LOCATORS_ONLY')
  assert.equal(match.matches.length,1)
  assert.equal(observed.evidenceHints([record],{...scope,baseSha:merge.mergeSha}).matches.length,0)
  assert.equal(observed.evidenceHints([record],{...scope,headSha:merge.mergeSha}).matches.length,0)
  assert.throws(()=>observed.evidenceHints([record,record],scope),/duplicate/)
})
