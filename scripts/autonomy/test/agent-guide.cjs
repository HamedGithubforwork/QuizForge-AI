'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../../..')
const instructions = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8')

function visibleMarkdown(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '').replace(/^```[^\n]*[\s\S]*?^```\s*$/gm, '')
}

function readGuide(name, index = instructions) {
  const file = `docs/autonomy/agents/${name}.md`
  const links = [...visibleMarkdown(index).matchAll(/(?<!!)\[[^\]\n]+\]\(([^)\s]+)\)/g)]
  assert.ok(links.some(([, target]) => target === file), `AGENTS.md must link to ${file}`)
  return fs.readFileSync(path.join(root, file), 'utf8')
}

// Policy tables are normative. Ignore prose, capitalization, spacing and item order.
function verifyPolicy(markdown, requirements) {
  const normalize = text => text.trim().replace(/\s+/g, ' ').toLowerCase()
  const values = text => text.split(',').map(normalize).sort()
  const rows = new Map()
  const lines = visibleMarkdown(markdown).split(/\r?\n/)
  const header = lines.findIndex(line => /^\s*\|\s*Policy\s*\|\s*Requirement\s*\|\s*$/i.test(line))
  assert.ok(header >= 0 && /^\s*\|\s*:?-+:?\s*\|\s*:?-+:?\s*\|\s*$/.test(lines[header + 1]), 'Missing policy table')
  for (const line of lines.slice(header + 2)) {
    if (!line.trim().startsWith('|')) break
    const cells = line.trim().split('|')
    assert.ok(cells.length === 4 && !cells[0] && !cells[3], `Invalid policy row: ${line}`)
    const key = normalize(cells[1])
    assert.ok(!rows.has(key), `Duplicate policy row: ${key}`)
    rows.set(key, values(cells[2]))
  }
  for (const [key, expected] of Object.entries(requirements)) {
    assert.deepEqual(rows.get(normalize(key)), values(expected), `Invalid policy: ${key}`)
  }
}

// Mutate a specific field in memory, without depending on prose or row order.
function changeRule(markdown, key, value) {
  return markdown.split('\n').map(line => {
    const name = line.split('|')[1]?.trim()
    return name?.toLowerCase() === key.toLowerCase() ? `| ${key} | ${value} |` : line
  }).join('\n')
}

function verifyGuideIndex() {
  for (const name of ['review', 'publication', 'merging', 'checkpoints', 'optimization', 'recovery']) {
    const guide = readGuide(name)
    assert.match(guide, /^# \S/m)
    assert.doesNotMatch(guide, /#\d+\b/)
  }
  assert.doesNotMatch(instructions, /#\d+\b/)
  assert.throws(() => readGuide('review', instructions.replaceAll('review.md', 'missing.md')), /must link/)
}

const standingRules = {
  'Standing policy default': 'disabled',
  'Standing policy scope': 'PRs created after activation only',
  'Sourcery AI': 'optional',
  'Refresh before each merge decision': 'live PR, CI, rulesets',
}

const historicalRules = {
  'Autonomy bridge runtime': 'active session only',
  'Checkpoint records': 'audit claims only',
  'Refresh on each historical resume': 'pinned graph, scoped historical merge facts',
  'Historical continuation': 'read-only, no replay of old approval',
  'History proves user approval': 'no',
  'History authorizes a new merge': 'no',
}

function verifyAuthorityRules() {
  verifyPolicy(readGuide('merging'), standingRules)
  verifyPolicy(readGuide('checkpoints'), historicalRules)
  verifyPolicy(readGuide('review'), {
    'Invocation evidence': 'active collaboration-tool record, target commit SHA, completed result',
    'Checkpoint assertions alone': 'insufficient',
  })
}

function verifyAuthorityRegressions() {
  const merging = readGuide('merging')
  verifyPolicy(changeRule(merging, 'Refresh before each merge decision', 'rulesets, CI, live PR'), standingRules)
  assert.throws(() => verifyPolicy(changeRule(merging, 'Standing policy scope', 'any PR'), standingRules),
    /Standing policy scope/)
  const history = readGuide('checkpoints')
  assert.throws(() => verifyPolicy(changeRule(history, 'History authorizes a new merge', 'Yes'), historicalRules),
    /History authorizes a new merge/)
}

function verifyManualRules() {
  const config = fs.readFileSync(path.join(root, '.codex/config.toml'), 'utf8')
  const limit = /\bmax_concurrent_threads_per_session\s*=\s*(\d+)\b/g
  for (const source of [config, instructions]) {
    assert.deepEqual([...source.matchAll(limit)].map(match => Number(match[1])), [3])
  }
  const requirements = {
    'Default merge mode': 'Manual',
    'Manual approval scope': 'repository, PR number, head SHA, target branch',
    'Every PR': 'independent Reviewer, independent QA, applicable specialists, final independent Merge Manager',
    'Automatic candidates': 'Security/Privacy',
  }
  const guidance = readGuide('merging')
  verifyPolicy(guidance, requirements)
  assert.throws(() => verifyPolicy(changeRule(guidance, 'Every PR', 'independent Reviewer'), requirements), /Every PR/)
  assert.throws(() => verifyPolicy(changeRule(guidance, 'Manual approval scope', 'repository, PR number, target branch'),
    requirements), /Manual approval scope/)
}

module.exports = {
  readGuide, verifyPolicy, changeRule,
  verifyGuideIndex, verifyAuthorityRules, verifyAuthorityRegressions, verifyManualRules,
}
