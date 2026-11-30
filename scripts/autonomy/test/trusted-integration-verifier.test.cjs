'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fsSync = require('node:fs')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { DEFAULT_CHECKPOINT, loadCheckpoint, resumeWithTrustedGitHub } = require('../integration-coordinator.cjs')

const repository = 'HamedGithubforwork/QuizForge-AI'
const mainSha = '62530b21f652be9dd174f13e58a6ef06e989ed6e'
const canonicalGraphApprovalCommit = 'd0d1ea289c05058371482cbb1521f07d478a1251'
const merge678 = '46f3412f673b0522cc1dfce2769e7e8d7d9d6aff'
const head678 = 'def1a9eb7a382df53246943fb4235d6407aff4b6'
const base678 = 'aad0afeda769a6715f2ba8351294b61839ff5fe6'
const merge695 = '4213fe2b7160bdc2e12c5e9661611544e251ae48'
const head695 = '176fc7961781d622519597a4c8268b33d40d4514'
const base695 = merge678
const merge690 = '2ebca6983ec10000d44c94d0168b3a0dd107f30f'
const head690 = '588b88521bd1104eceb5dfc94c2dd3f4a7831358'
const base690 = '7271f89a5b0da7be713f39a7db0dcc37e6af8786'
const merge691 = '62530b21f652be9dd174f13e58a6ef06e989ed6e'
const head691 = 'c8032c9fa06aa99cebd28d1d1728fc7f8c1b5c9e'
const base691 = merge690
const graphPath = path.join(__dirname, '..', '..', '..', 'docs', 'autonomy', 'integration-task-graph.json')
const canonicalGraphText = fsSync.readFileSync(graphPath, "utf8").split("\r\n").join("\n")

function sha1Blob(text) {
  return crypto.createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex')
}

function pr(number, headSha, baseSha, mergeSha) {
  return {
    number, state: 'closed', merged: true, merged_at: '2026-11-09T12:00:00Z',
    merge_commit_sha: mergeSha,
    base: { ref: 'main', repo: { full_name: repository } },
    head: { sha: headSha, repo: { full_name: repository } },
  }
}

function fixtureApi({ graphText, failPr = new Set(), moveMain = false, unprotectedMain = false, badAncestry = false,
  missingManifest = false, apiOutage = false, badPrScope = false, badParent = false,
  badGraphAncestry = false, badPrScopeNumber = null, badParentPr = null, badBaseParentPr = null, badMergeShaPr = null,
  badPrNumber = null, badTargetPr = null, badAncestryPr = null, identicalAncestryPr = null,
  swapParentOrderPr = null, onRequest } = {}) {
  const text = graphText === undefined ? canonicalGraphText :
    typeof graphText === 'string' ? graphText : JSON.stringify(graphText, null, 2) + '\n'
  const calls = []
  const originalFetch = global.fetch
  global.fetch = async url => {
    calls.push(String(url))
    await onRequest?.(String(url))
    if (apiOutage) return { ok: false, status: 429, json: async () => ({}) }
    const route = new URL(String(url)).pathname.replace(`/repos/${repository}`, '')
    let body
    if (route === '/branches/main') {
      const number = calls.filter(item => item.includes('/branches/main')).length
      body = { protected: !unprotectedMain, commit: { sha: moveMain && number > 1 ? 'c'.repeat(40) : mainSha } }
    } else if (route.startsWith('/contents/') && missingManifest) {
      return { ok: false, status: 404, json: async () => ({}) }
    }
    else if (route.startsWith('/contents/')) body = {
      type: 'file', path: 'docs/autonomy/integration-task-graph.json', encoding: 'base64',
      content: Buffer.from(text).toString('base64'), sha: sha1Blob(text),
    }
    else if (route === '/pulls/678') {
      if (failPr.has(678)) return { ok: false, status: 503, json: async () => ({}) }
      body = pr(678, head678, base678, merge678)
      if (badPrScope) body.head.sha = 'c'.repeat(40)
    } else if (route === '/pulls/695') {
      if (failPr.has(695)) return { ok: false, status: 503, json: async () => ({}) }
      body = pr(695, head695, base695, merge695)
      if (badPrScope) body.head.sha = 'c'.repeat(40)
    } else if (route === '/pulls/690') {
      if (failPr.has(690)) return { ok: false, status: 503, json: async () => ({}) }
      body = pr(690, head690, base690, merge690)
      if (badPrScope || badPrScopeNumber === 690) body.head.sha = 'c'.repeat(40)
    } else if (route === '/pulls/691') {
      if (failPr.has(691)) return { ok: false, status: 503, json: async () => ({}) }
      body = pr(691, head691, base691, merge691)
      if (badPrScope || badPrScopeNumber === 691) body.head.sha = 'c'.repeat(40)
      if (badMergeShaPr === 691) body.merge_commit_sha = 'c'.repeat(40)
      if (badPrNumber === 691) body.number = 690
      if (badTargetPr === 691) body.base.ref = 'codex/agent-review-quality-followup-20261107'
    } else if (route === `/commits/${merge678}`) body = { sha: merge678, parents: [{ sha: base678 }, { sha: badParent ? 'c'.repeat(40) : head678 }] }
    else if (route === `/commits/${merge695}`) body = { sha: merge695, parents: [{ sha: base695 }, { sha: badParent ? 'c'.repeat(40) : head695 }] }
    else if (route === `/commits/${merge690}`) {
      const parents = [{ sha: badBaseParentPr === 690 ? 'c'.repeat(40) : base690 },
        { sha: badParent || badParentPr === 690 ? 'c'.repeat(40) : head690 }]
      body = { sha: merge690, parents: swapParentOrderPr === 690 ? parents.reverse() : parents }
    }
    else if (route === `/commits/${merge691}`) {
      const parents = [{ sha: badBaseParentPr === 691 ? 'c'.repeat(40) : base691 },
        { sha: badParent || badParentPr === 691 ? 'c'.repeat(40) : head691 }]
      body = { sha: merge691, parents: swapParentOrderPr === 691 ? parents.reverse() : parents }
    }
    else if (route.startsWith('/compare/')) {
      const isGraphAncestry = route.includes(canonicalGraphApprovalCommit)
      const comparedSha = route.slice('/compare/'.length).split('...')[0]
      const badHistoricalAncestry = badAncestry ||
        (badAncestryPr === 690 && comparedSha === merge690) || (badAncestryPr === 691 && comparedSha === merge691)
      const identicalHistoricalAncestry =
        (identicalAncestryPr === 690 && comparedSha === merge690) ||
        (identicalAncestryPr === 691 && comparedSha === merge691)
      body = {
        status: (isGraphAncestry ? badGraphAncestry : badHistoricalAncestry)
          ? 'diverged' : identicalHistoricalAncestry ? 'identical' : 'ahead',
        behind_by: 0,
      }
    }
    else throw new Error(`Unexpected GitHub request ${route}`)
    return { ok: true, status: 200, json: async () => body }
  }
  return { calls, restore: () => { global.fetch = originalFetch } }
}

async function tempCheckpoint() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'qfn-trusted-reconcile-'))
  const file = path.join(dir, 'checkpoint.json')
  await fs.copyFile(DEFAULT_CHECKPOINT, file)
  return { dir, file }
}

test('mocked GitHub API merge facts unlock the historical dependency chain without persisting trust claims', async () => {
  const temp = await tempCheckpoint()
  const original = await fs.readFile(DEFAULT_CHECKPOINT)
  const api = fixtureApi()
  try {
    const before = await fs.readFile(temp.file)
    const result = await resumeWithTrustedGitHub(temp.file)
    assert.equal(result.task.id, 'pr-695-reconcile')
    assert.equal(result.reason, 'selected')
    assert.equal(result.state.tasks.find(item => item.id === 'pr-678-complete').status, 'completed')
    assert.equal(result.state.tasks.find(item => item.id === 'pr-695-merge').status, 'completed')
    assert.equal(result.state.automaticMergePolicy.status, 'disabled')
    assert.equal(api.calls.some(url => url.includes('/rulesets/')), false,
      'read-only history reconciliation does not inspect bypass actors or use merge-protection evidence')
    const after = JSON.parse(await fs.readFile(temp.file, 'utf8'))
    assert.equal(JSON.stringify(after).includes('verifiedHistoricalMerges'), false)
    assert.equal(JSON.stringify(after).includes('trustedMergeIds'), false)
    assert.deepEqual(await fs.readFile(DEFAULT_CHECKPOINT), original)
    assert.ok(api.calls.some(url => url.includes(`/contents/docs/autonomy/integration-task-graph.json?ref=${canonicalGraphApprovalCommit}`)))
    assert.ok(api.calls.some(url => url.includes(`/contents/docs/autonomy/integration-task-graph.json?ref=${mainSha}`)))
    assert.ok(api.calls.some(url => url.includes(`/compare/${canonicalGraphApprovalCommit}...${mainSha}`)))
    assert.ok(api.calls.some(url => url.endsWith('/pulls/678')))
    assert.ok(api.calls.some(url => url.endsWith('/pulls/695')))
    assert.ok(api.calls.some(url => url.endsWith('/pulls/690')))
    assert.ok(api.calls.some(url => url.endsWith('/pulls/691')))
    assert.notDeepEqual(before, await fs.readFile(temp.file))
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('fresh session resume repeats mocked GitHub API verification instead of trusting prior in-memory state', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    await resumeWithTrustedGitHub(temp.file)
    const firstCount = api.calls.length
    const reloaded = await loadCheckpoint(temp.file)
    // Ordinary checkpoint restoration intentionally has no in-memory trust.
    assert.equal(reloaded.selectedTaskId, null)
    // A second resume uses the same preserved checkpoint but performs a new
    // authoritative read before any continuation decision.
    const resumed = await resumeWithTrustedGitHub(temp.file)
    assert.equal(resumed.task.id, 'pr-695-reconcile')
    assert.ok(api.calls.length > firstCount)
    assert.ok(api.calls.slice(firstCount).some(url => url.endsWith('/pulls/678')))
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('canonical #690 and #691 historical merges require exact PR identity and ordered merge parents', async t => {
  for (const scenario of [
    ['exact facts', {}, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge', 'pr-691-merge'], true, true],
    ['mismatched PR #691 head', { badPrScopeNumber: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], false, false],
    ['mismatched PR #691 number', { badPrNumber: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], false, false],
    ['mismatched PR #691 merge SHA', { badMergeShaPr: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], false, false],
    ['mismatched PR #691 target branch', { badTargetPr: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], false, false],
    ['mismatched PR #691 base parent', { badBaseParentPr: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], true, false],
    ['mismatched PR #691 merge parent', { badParentPr: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], true, false],
    ['reversed PR #691 merge parent order', { swapParentOrderPr: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], true, false],
    ['mismatched PR #691 ancestry', { badAncestryPr: 691 }, ['pr-678-complete', 'pr-695-merge', 'pr-690-merge'], true, true],
  ]) {
    await t.test(scenario[0], async () => {
      const temp = await tempCheckpoint()
      const checkpoint = await loadCheckpoint(temp.file)
      const api = fixtureApi(scenario[1])
      try {
        const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
        const verified = await verifyTrustedHistoricalMerges(checkpoint)
        assert.deepEqual([...verified], scenario[2])
        assert.ok(api.calls.some(url => url.endsWith(`/commits/${merge690}`)))
        assert.equal(api.calls.some(url => url.endsWith(`/commits/${merge691}`)), scenario[3])
        assert.ok(api.calls.some(url => url.endsWith(`/compare/${merge690}...${mainSha}`)))
        assert.equal(api.calls.some(url => url.endsWith(`/compare/${merge691}...${mainSha}`)), scenario[4])
      } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
    })
  }
})

test('a failed prerequisite historical merge prevents #691 and its descendants from being trusted', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = await loadCheckpoint(temp.file)
  const api = fixtureApi({ failPr: new Set([690]) })
  try {
    const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
    const verified = await verifyTrustedHistoricalMerges(checkpoint)
    assert.deepEqual([...verified], ['pr-678-complete', 'pr-695-merge'])
    assert.equal(api.calls.some(url => url.endsWith('/pulls/691')), false,
      '#691 evidence must not be accepted after its #690 historical dependency failed')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('an identical #691 merge-to-main comparison is valid when its merge is the current main tip', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = await loadCheckpoint(temp.file)
  const api = fixtureApi({ identicalAncestryPr: 691 })
  try {
    const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
    const verified = await verifyTrustedHistoricalMerges(checkpoint)
    assert.deepEqual([...verified], [
      'pr-678-complete', 'pr-695-merge', 'pr-690-merge', 'pr-691-merge',
    ])
    assert.ok(api.calls.some(url => url.endsWith(`/compare/${merge691}...${mainSha}`)))
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('unprotected main fails before trusting historical merge records', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = await loadCheckpoint(temp.file)
  const api = fixtureApi({ unprotectedMain: true })
  try {
    const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
    await assert.rejects(verifyTrustedHistoricalMerges(checkpoint), /did not confirm a protected main revision/)
    assert.equal(api.calls.some(url => url.includes('/pulls/')), false)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('checkpoint PR #691 base refs must match the canonical main target before GitHub PR evidence is read', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = await loadCheckpoint(temp.file)
  for (const taskId of ['pr-691-reconcile', 'pr-691-merge']) {
    checkpoint.tasks.find(item => item.id === taskId).pr.baseRef = 'codex/agent-review-quality-followup-20261107'
  }
  const api = fixtureApi()
  try {
    const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
    await assert.rejects(verifyTrustedHistoricalMerges(checkpoint), /kinds, PR scopes, or dependency edges differ/)
    assert.equal(api.calls.some(url => url.includes('/pulls/')), false)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('checkpoint merge SHAs and forged completion events cannot replace failed live PR verification', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = JSON.parse(await fs.readFile(temp.file, 'utf8'))
  checkpoint.tasks.find(item => item.id === 'pr-678-complete').pr.mergeCommitSha = 'f'.repeat(40)
  checkpoint.tasks.find(item => item.id === 'pr-678-complete').result.mergeCommitSha = 'f'.repeat(40)
  checkpoint.events.push({ sequence: checkpoint.events.length + 1, type: 'historical_merge_confirmed',
    taskId: 'pr-678-complete', evidenceRef: 'docs/autonomy/integration-workflow.md', headSha: head678, targetBranch: 'main' })
  await fs.writeFile(temp.file, `${JSON.stringify(checkpoint, null, 2)}\n`)
  const before = await fs.readFile(temp.file)
  const api = fixtureApi({ failPr: new Set([678, 695, 690, 691]) })
  try {
    const result = await resumeWithTrustedGitHub(temp.file)
    assert.notEqual(result.task?.id, 'pr-695-reconcile')
    assert.equal(result.state.selectedTaskId, null)
    const after = JSON.parse(await fs.readFile(temp.file, 'utf8'))
    assert.notDeepEqual(await fs.readFile(temp.file), before) // unverified work claims are reset
    assert.equal(after.tasks.find(item => item.id === 'pr-678-complete').pr.mergeCommitSha, 'f'.repeat(40))
    assert.ok(after.events.some(item => item.type === 'historical_merge_confirmed' && item.taskId === 'pr-678-complete'))
    assert.notEqual(after.selectedTaskId, 'pr-695-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('tampered task IDs or dependency edges fail before selecting work', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = JSON.parse(await fs.readFile(temp.file, 'utf8'))
  checkpoint.tasks.find(item => item.id === 'pr-690-reconcile').dependencies = []
  await fs.writeFile(temp.file, `${JSON.stringify(checkpoint, null, 2)}\n`)
  const before = await fs.readFile(temp.file)
  const api = fixtureApi()
  try {
    await assert.rejects(resumeWithTrustedGitHub(temp.file), /task IDs, kinds, PR scopes, or dependency edges differ/)
    assert.deepEqual(await fs.readFile(temp.file), before)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('canonical graph rejects a merge task relabelled as work or scoped to another PR', async t => {
  for (const tamper of [
    task => { task.kind = 'work' },
    task => { task.pr.number = 699 },
  ]) {
    await t.test(tamper.toString().includes('kind') ? 'kind change' : 'PR identity change', async () => {
      const temp = await tempCheckpoint()
      const checkpoint = await loadCheckpoint(temp.file)
      tamper(checkpoint.tasks.find(item => item.id === 'pr-695-merge'))
      const api = fixtureApi()
      try {
        const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
        await assert.rejects(verifyTrustedHistoricalMerges(checkpoint), /kinds, PR scopes/)
      } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
    })
  }
})

test('canonical graph rejects dependency cycles', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = await loadCheckpoint(temp.file)
  const graph = JSON.parse(await fs.readFile(graphPath, 'utf8'))
  graph.tasks.find(item => item.id === 'pr-678-complete').dependencies = ['pr-695-merge']
  const api = fixtureApi({ graphText: graph })
  try {
    const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
    await assert.rejects(verifyTrustedHistoricalMerges(checkpoint), /pinned graph identity/)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('canonical historical merge cannot be reassigned to a mismatched task node', async t => {
  for (const tamper of [
    graph => { graph.historicalMerges[1].taskId = 'pr-690-merge' },
    graph => { graph.historicalMerges[1].taskId = 'pr-695-reconcile' },
  ]) {
    await t.test(tamper.toString().includes('pr-690-merge') ? 'different PR identity' : 'work node kind', async () => {
      const temp = await tempCheckpoint()
      const checkpoint = await loadCheckpoint(temp.file)
      const graph = JSON.parse(await fs.readFile(graphPath, 'utf8'))
      tamper(graph)
      const api = fixtureApi({ graphText: graph })
      try {
        const { verifyTrustedHistoricalMerges } = require('../trusted-integration-verifier.cjs')
        await assert.rejects(verifyTrustedHistoricalMerges(checkpoint), /pinned graph identity/)
      } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
    })
  }
})

test('mutating a trusted resume object invalidates its capability before exported advance', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    const result = await resumeWithTrustedGitHub(temp.file)
    const mergeTask = result.state.tasks.find(item => item.id === 'pr-695-merge')
    mergeTask.kind = 'work'
    mergeTask.pr = null
    mergeTask.result = null
    mergeTask.dependencies = []
    const reconcile = result.state.tasks.find(item => item.id === 'pr-695-reconcile')
    reconcile.status = 'completed'
    reconcile.dependencies = []
    const { advance } = require('../integration-coordinator.cjs')
    assert.throws(() => advance(result.state), /changed after verification/)
    assert.notEqual(result.state.selectedTaskId, 'pr-690-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('caller-added serialization hooks cannot hide mutation from trusted state fingerprinting', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    const { advance } = require('../integration-coordinator.cjs')
    Object.defineProperty(resumed.state, 'toJSON', { value: () => ({ forged: 'same-looking-state' }) })
    assert.throws(() => advance(resumed.state), /changed after verification/)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('nested Proxy cannot forge a completed task behind normal-looking descriptors', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    const target = resumed.state.tasks.find(item => item.id === 'pr-690-reconcile')
    let statusReads = 0
    const forged = new Proxy(target, {
      get(object, property, receiver) {
        if (property === 'status') { statusReads += 1; return 'completed' }
        return Reflect.get(object, property, receiver)
      },
      getOwnPropertyDescriptor: (object, property) => Reflect.getOwnPropertyDescriptor(object, property),
      ownKeys: object => Reflect.ownKeys(object),
    })
    resumed.state.tasks[resumed.state.tasks.indexOf(target)] = forged
    const { advance } = require('../integration-coordinator.cjs')
    assert.throws(() => advance(resumed.state), /changed after verification/)
    assert.equal(statusReads, 0)
    assert.notEqual(resumed.state.selectedTaskId, 'pr-691-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('relabelled unmerged merge task cannot advance its dependent after trusted resume', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    const forged = resumed.state.tasks.find(item => item.id === 'pr-690-merge')
    forged.kind = 'work'
    forged.pr = null
    forged.result = null
    forged.approval = null
    forged.status = 'completed'
    const { advance, begin } = require('../integration-coordinator.cjs')
    assert.throws(() => advance(resumed.state), /changed after verification/)
    assert.throws(() => begin(resumed.state), /changed after verification/)
    assert.notEqual(resumed.state.selectedTaskId, 'pr-691-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('tampered loaded state cannot enter trusted transition when live PR verification is unavailable', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi({ failPr: new Set([678, 695, 690, 691]) })
  try {
    const fabricated = await loadCheckpoint(temp.file)
    fabricated.tasks.find(item => item.id === 'pr-695-reconcile').status = 'completed'
    fabricated.tasks.find(item => item.id === 'pr-695-reconcile').dependencies = []
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    await assert.rejects(transitionAndSaveWithTrustedGitHub(temp.file, fabricated, { type: 'begin' }),
      /unmodified state from trusted resume/)
    assert.equal(fabricated.selectedTaskId, null)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('ordinary loaded-checkpoint transition cannot advance relabelled merge completion claims', async () => {
  const temp = await tempCheckpoint()
  try {
    const checkpoint = JSON.parse(await fs.readFile(temp.file, 'utf8'))
    const fakeMerge = checkpoint.tasks.find(item => item.id === 'pr-690-merge')
    fakeMerge.kind = 'work'
    fakeMerge.pr = null
    fakeMerge.result = { evidenceRef: 'docs/autonomy/integration-workflow.md' }
    fakeMerge.status = 'completed'
    const fakePrerequisite = checkpoint.tasks.find(item => item.id === 'pr-690-reconcile')
    fakePrerequisite.status = 'completed'
    fakePrerequisite.dependencies = []
    await fs.writeFile(temp.file, `${JSON.stringify(checkpoint, null, 2)}\n`)
    const fabricated = await loadCheckpoint(temp.file)
    const { transitionAndSave } = require('../integration-coordinator.cjs')
    const result = await transitionAndSave(temp.file, fabricated, { type: 'begin' })
    assert.notEqual(fabricated.selectedTaskId, 'pr-691-reconcile')
    assert.notEqual(result.task?.id, 'pr-691-reconcile')
    assert.equal(result.reason, 'blocked')
  } finally { await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('mutated resumed completion claim cannot be refreshed by trusted transition after PR API failure', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    resumed.state.tasks.find(item => item.id === 'pr-695-reconcile').status = 'completed'
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    await assert.rejects(transitionAndSaveWithTrustedGitHub(temp.file, resumed.state, { type: 'begin' }),
      /changed after verification/)
    assert.equal(resumed.state.selectedTaskId, 'pr-695-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('trusted transition aborts when fetch mutates state or checkpoint during verification', async () => {
  const temp = await tempCheckpoint()
  let resumedState
  let changed = false
  const api = fixtureApi({ onRequest: async () => {
    if (!resumedState || changed) return
    changed = true
    resumedState.tasks.find(item => item.id === 'pr-695-reconcile').status = 'completed'
    const disk = JSON.parse(await fs.readFile(temp.file, 'utf8'))
    disk.tasks.find(item => item.id === 'pr-695-reconcile').status = 'completed'
    await fs.writeFile(temp.file, `${JSON.stringify(disk, null, 2)}\n`)
  } })
  try {
    const resume = await resumeWithTrustedGitHub(temp.file)
    resumedState = resume.state
    // The first simulated fetch on the next transition mutates both objects.
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    const beforeTransition = await fs.readFile(temp.file)
    await assert.rejects(transitionAndSaveWithTrustedGitHub(temp.file, resumedState, { type: 'begin' }),
      /changed after verification|changed during trusted GitHub verification/)
    const after = await fs.readFile(temp.file)
    assert.notDeepEqual(after, beforeTransition) // only the injected concurrent edit persists
    assert.equal(JSON.parse(after).selectedTaskId, 'pr-695-reconcile')
    assert.equal(resumedState.selectedTaskId, 'pr-695-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('trusted transition aborts when the caller changes the operation during GitHub verification', async () => {
  const temp = await tempCheckpoint()
  let transition
  const api = fixtureApi({ onRequest: async () => {
    if (transition) {
      transition.taskId = 'pr-698-review'
      transition = null
    }
  } })
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    const before = await fs.readFile(temp.file)
    transition = {
      type: 'complete', taskId: 'pr-695-reconcile',
      payload: { evidenceRef: 'docs/autonomy/integration-workflow.md' },
    }
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    await assert.rejects(transitionAndSaveWithTrustedGitHub(temp.file, resumed.state, transition),
      /transition changed during trusted GitHub verification/)
    assert.deepEqual(await fs.readFile(temp.file), before)
    assert.equal(resumed.state.selectedTaskId, 'pr-695-reconcile')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('trusted transition rechecks its operation after the final checkpoint read await', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  let transition
  const originalReadFile = fs.readFile
  let checkpointReads = 0
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    const before = await originalReadFile(temp.file)
    transition = {
      type: 'complete', taskId: 'pr-695-reconcile',
      payload: { evidenceRef: 'docs/autonomy/integration-workflow.md' },
    }
    fs.readFile = async (file, ...args) => {
      const result = await originalReadFile(file, ...args)
      if (path.resolve(String(file)) === path.resolve(temp.file)) {
        checkpointReads += 1
        if (checkpointReads === 2) transition.taskId = 'pr-698-review'
      }
      return result
    }
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    await assert.rejects(transitionAndSaveWithTrustedGitHub(temp.file, resumed.state, transition),
      /transition changed during trusted GitHub verification/)
    assert.deepEqual(await originalReadFile(temp.file), before)
    assert.equal(resumed.state.selectedTaskId, 'pr-695-reconcile')
  } finally {
    fs.readFile = originalReadFile
    api.restore()
    await fs.rm(temp.dir, { recursive: true, force: true })
  }
})

test('resume refuses to overwrite a checkpoint replaced during GitHub verification', async () => {
  const temp = await tempCheckpoint()
  let changed = false
  const api = fixtureApi({ onRequest: async () => {
    if (changed) return
    changed = true
    const disk = JSON.parse(await fs.readFile(temp.file, 'utf8'))
    disk.tasks.find(item => item.id === 'pr-695-reconcile').status = 'ready'
    await fs.writeFile(temp.file, `${JSON.stringify(disk, null, 2)}\n`)
  } })
  try {
    const before = await fs.readFile(temp.file)
    await assert.rejects(resumeWithTrustedGitHub(temp.file), /changed while trusted GitHub verification was in progress/)
    assert.notDeepEqual(await fs.readFile(temp.file), before)
    assert.equal(JSON.parse(await fs.readFile(temp.file, 'utf8')).revision, JSON.parse(before).revision)
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('an unmodified trusted session preserves verified merge dependencies through a Coordinator transition', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi()
  try {
    const resumed = await resumeWithTrustedGitHub(temp.file)
    assert.equal(resumed.task.id, 'pr-695-reconcile')
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    const next = await transitionAndSaveWithTrustedGitHub(temp.file, resumed.state, {
      type: 'complete', taskId: 'pr-695-reconcile',
      payload: { evidenceRef: 'docs/autonomy/integration-workflow.md' },
    })
    assert.equal(next.task.id, 'pr-698-review')
    assert.equal(next.reason, 'selected')
    const downstream = await transitionAndSaveWithTrustedGitHub(temp.file, resumed.state, {
      type: 'complete', taskId: 'pr-698-review',
      payload: { evidenceRef: 'docs/autonomy/integration-workflow.md' },
    })
    assert.equal(downstream.task.id, 'pr-690-reconcile')
    assert.equal(downstream.reason, 'selected')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('missing main manifest, API outage or rate limit, moving main, and bad ancestry fail closed', async t => {
  const scenarios = [
    ['manifest absent on main', { missingManifest: true }],
    ['approved graph source ancestry fails', { badGraphAncestry: true }],
    ['API outage or rate limit', { apiOutage: true }],
    ['main moves during verification', { moveMain: true }],
    ['merge ancestry fails', { badAncestry: true }],
    ['changed PR head scope', { badPrScope: true }],
    ['wrong merge commit parents', { badParent: true }],
  ]
  for (const [label, options] of scenarios) {
    await t.test(label, async () => {
      const temp = await tempCheckpoint()
      const before = await fs.readFile(temp.file)
      const api = fixtureApi(options)
      try {
        if (['merge ancestry fails', 'changed PR head scope', 'wrong merge commit parents'].includes(label)) {
          const result = await resumeWithTrustedGitHub(temp.file)
          assert.notEqual(result.task?.id, 'pr-695-reconcile')
          assert.equal(result.state.automaticMergePolicy.status, 'disabled')
        } else {
          if (label === 'approved graph source ancestry fails') {
            await assert.rejects(resumeWithTrustedGitHub(temp.file), /approved canonical graph source commit/)
          } else await assert.rejects(resumeWithTrustedGitHub(temp.file))
          assert.deepEqual(await fs.readFile(temp.file), before)
          if (label === 'approved graph source ancestry fails') {
            assert.equal(api.calls.some(url => url.endsWith('/pulls/678') || url.endsWith('/pulls/695')), false,
              'invalid source ancestry must fail before any historical PR can release dependent work')
          }
        }
      } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
    })
  }
})

test('canonical graph changes fail even when the forged JSON has a matching Git blob SHA', async () => {
  const temp = await tempCheckpoint()
  const graph = JSON.parse(await fs.readFile(graphPath, 'utf8'))
  graph.tasks.find(task => task.id === 'pr-690-reconcile').dependencies = ['pr-678-complete']
  const tamperedText = `${JSON.stringify(graph, null, 2)}\n`
  const api = fixtureApi({ graphText: tamperedText })
  try {
    await assert.rejects(resumeWithTrustedGitHub(temp.file), /pinned graph identity/)
    assert.equal(api.calls.some(url => url.includes('/pulls/')), false,
      'the verifier must reject the graph before consulting merge records')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('unverified merge dependencies do not prevent independent canonical work from advancing', async () => {
  const temp = await tempCheckpoint()
  const api = fixtureApi({ failPr: new Set([695]) })
  try {
    const result = await resumeWithTrustedGitHub(temp.file)
    assert.equal(result.state.tasks.find(task => task.id === 'pr-678-complete').status, 'completed')
    assert.equal(result.state.tasks.find(task => task.id === 'pr-695-merge').status, 'completed',
      'the checkpoint completion remains audit data when the live PR observation fails')
    assert.equal(result.task.id, 'pr-695-reconcile',
      'work depending only on verified PR #678 remains actionable when PR #695 cannot be verified')
    assert.equal(result.reason, 'selected')
    assert.notEqual(result.task.id, 'pr-690-reconcile',
      'work depending on unverified PR #695 must remain unselected')
    assert.equal(result.state.automaticMergePolicy.status, 'disabled')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('clearing completed work claims also clears stale objective-complete status before selection', async () => {
  const temp = await tempCheckpoint()
  const checkpoint = JSON.parse(await fs.readFile(temp.file, 'utf8'))
  checkpoint.status = 'completed'
  checkpoint.stopReason = 'objective_complete'
  await fs.writeFile(temp.file, `${JSON.stringify(checkpoint, null, 2)}\n`)
  const api = fixtureApi({ failPr: new Set([678, 695, 690, 691]) })
  try {
    const result = await resumeWithTrustedGitHub(temp.file)
    assert.equal(result.task, null)
    assert.equal(result.reason, 'blocked')
    assert.equal(result.state.status, 'blocked')
    assert.equal(result.state.stopReason, 'no_actionable_task')
  } finally { api.restore(); await fs.rm(temp.dir, { recursive: true, force: true }) }
})

test('LIVE: actual #678 and #695 merges release downstream work on a disposable checkpoint', {
  skip: process.env.QFN_LIVE_HISTORY_RECONCILIATION !== '1',
}, async () => {
  const temp = await tempCheckpoint()
  const originalCheckpoint = await fs.readFile(DEFAULT_CHECKPOINT)
  try {
    const result = await resumeWithTrustedGitHub(temp.file)
    assert.equal(result.state.tasks.find(task => task.id === 'pr-678-complete').status, 'completed')
    assert.equal(result.state.tasks.find(task => task.id === 'pr-695-merge').status, 'completed')
    assert.equal(result.state.tasks.find(task => task.id === 'pr-690-reconcile').status, 'ready')
    assert.equal(result.state.automaticMergePolicy.status, 'disabled')
      assert.equal(result.task?.id, 'pr-695-reconcile')

      // This synthetic completion represents local reconciliation work only;
      // it is not a GitHub merge fact or authorization. Complete it only in
      // the disposable checkpoint to demonstrate the verified PR #695 merge
      // releasing its downstream reconciliation task.
    const { transitionAndSaveWithTrustedGitHub } = require('../integration-coordinator.cjs')
    const continuation = await transitionAndSaveWithTrustedGitHub(temp.file, result.state, {
        type: 'complete', taskId: 'pr-695-reconcile',
      payload: { evidenceRef: 'docs/autonomy/integration-workflow.md' },
    })
    assert.equal(continuation.reason, 'selected')
      assert.equal(result.state.automaticMergePolicy.status, 'disabled')
      assert.equal(continuation.task?.id, 'pr-698-review',
        'independent canonical work precedes the next PR #690 dependency task')
      const afterIndependent = await transitionAndSaveWithTrustedGitHub(temp.file, result.state, {
        type: 'complete', taskId: 'pr-698-review',
        payload: { evidenceRef: 'docs/autonomy/integration-workflow.md' },
      })
      assert.equal(afterIndependent.task?.id, 'pr-690-reconcile',
        'the verified PR #695 merge now makes its downstream reconciliation actionable')
      assert.equal(afterIndependent.reason, 'selected')
      assert.equal(result.state.automaticMergePolicy.status, 'disabled')
    assert.deepEqual(await fs.readFile(DEFAULT_CHECKPOINT), originalCheckpoint,
      'live reconciliation must leave the version-controlled checkpoint untouched')
  } finally { await fs.rm(temp.dir, { recursive: true, force: true }) }
})
