const assert = require('node:assert/strict')
const test = require('node:test')

const SEMANTIC_LIMIT_BYTES = 512 * 1024
const HISTORICAL_PROXY_LIMIT_BYTES = 512 * 1024
const HISTORICAL_CORRECTED_PROXY_LIMIT_BYTES = 2 * 1024 * 1024
const USER_PREFIX = 'Review these borderline short answers:\n\n'

// Historical, synthetic PR #686 review fixture: this fixed-value model records the
// original 512 KiB proxy cap and a hypothetical 2 MiB allowance for request
// envelope overhead. It does not read live configuration and does not describe
// the reconciled PR #686 Caddy cap of 4 MiB.

function pythonCompatibleJson(value) {
  const compact = JSON.stringify(value)
  let output = ''
  let insideString = false
  let escaped = false

  for (const character of compact) {
    if (insideString) {
      output += character
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') insideString = false
      continue
    }

    if (character === '"') insideString = true
    output += character
    if (character === ',' || character === ':') output += ' '
  }

  return output
}

function escapeNonAsciiForJson(value) {
  // Escaped non-ASCII is a valid JSON encoding and provides a worst-case
  // request-size bound; the browser fetch path uses compact JSON.stringify.
  return JSON.stringify(value).replace(/[^\x00-\x7f]/gu, character => {
    const codePoint = character.codePointAt(0)
    if (codePoint <= 0xffff) {
      return `\\u${codePoint.toString(16).padStart(4, '0')}`
    }

    const adjusted = codePoint - 0x10000
    const high = 0xd800 + (adjusted >> 10)
    const low = 0xdc00 + (adjusted & 0x3ff)
    return `\\u${high.toString(16)}\\u${low.toString(16)}`
  })
}

function buildCasesAtSemanticLimit(targetBytes) {
  const aliasGroups = Array.from({ length: 9 }, () => Array(30).fill(''))
  const makeCases = () => aliasGroups.map((aliases, questionIndex) => ({
    question_index: questionIndex,
    question: 'What is a reliable transport protocol?',
    correct_answer: 'TCP provides reliable ordered delivery.',
    accepted_answers: ['TCP'],
    answer_groups: [aliases],
    required_group_count: 1,
    student_answer: 'a reliable transport protocol',
    explanation: 'TCP is reliable and ordered.',
  }))

  let cases = makeCases()
  const initialBytes = Buffer.byteLength(USER_PREFIX + pythonCompatibleJson(cases))
  let remaining = targetBytes - initialBytes
  assert.ok(remaining >= 0)

  for (const aliases of aliasGroups) {
    for (let index = 0; index < aliases.length && remaining > 0; index += 1) {
      const emojiCount = Math.min(2000, Math.floor(remaining / 4))
      aliases[index] = '😀'.repeat(emojiCount)
      remaining -= emojiCount * 4

      if (remaining > 0 && emojiCount < 2000) {
        aliases[index] += 'x'.repeat(Math.min(2000 - emojiCount, remaining))
        remaining -= Math.min(2000 - emojiCount, remaining)
      }
    }
  }

  assert.equal(remaining, 0, 'Fixture must fit supported case and alias bounds')
  cases = makeCases()
  assert.equal(
    Buffer.byteLength(USER_PREFIX + pythonCompatibleJson(cases)),
    targetBytes,
  )
  return cases
}

function reviewRequestBodyLimit(requestBodyBytes, proxyLimitBytes) {
  return requestBodyBytes > proxyLimitBytes
    ? [{ code: 'proxy_limit_below_valid_request', requestBodyBytes, proxyLimitBytes }]
    : []
}

test('historical 512 KiB proxy cap is exceeded by valid worst-case escaped JSON', () => {
  const cases = buildCasesAtSemanticLimit(SEMANTIC_LIMIT_BYTES)
  const semanticBytes = Buffer.byteLength(USER_PREFIX + pythonCompatibleJson(cases))
  const encodedHttpBody = escapeNonAsciiForJson({ cases })
  const requestBodyBytes = Buffer.byteLength(encodedHttpBody)

  assert.equal(semanticBytes, SEMANTIC_LIMIT_BYTES)
  assert.ok(requestBodyBytes > HISTORICAL_PROXY_LIMIT_BYTES)
  assert.deepEqual(
    reviewRequestBodyLimit(requestBodyBytes, HISTORICAL_PROXY_LIMIT_BYTES),
    [{
      code: 'proxy_limit_below_valid_request',
      requestBodyBytes,
      proxyLimitBytes: HISTORICAL_PROXY_LIMIT_BYTES,
    }],
  )
})

test('historical fixed-value model accepts the proposed proxy allowance for the same request', () => {
  const cases = buildCasesAtSemanticLimit(SEMANTIC_LIMIT_BYTES)
  const encodedHttpBody = escapeNonAsciiForJson({ cases })
  const requestBodyBytes = Buffer.byteLength(encodedHttpBody)

  assert.ok(requestBodyBytes <= HISTORICAL_CORRECTED_PROXY_LIMIT_BYTES)
  assert.deepEqual(
    reviewRequestBodyLimit(requestBodyBytes, HISTORICAL_CORRECTED_PROXY_LIMIT_BYTES),
    [],
  )
})

test('browser JSON.stringify sends the same emoji fixture as raw UTF-8', () => {
  const cases = buildCasesAtSemanticLimit(SEMANTIC_LIMIT_BYTES)
  const browserBody = JSON.stringify({ cases })
  const browserBodyBytes = Buffer.byteLength(browserBody)
  const worstCaseEscapedBytes = Buffer.byteLength(escapeNonAsciiForJson({ cases }))

  assert.ok(browserBodyBytes <= HISTORICAL_PROXY_LIMIT_BYTES)
  assert.ok(browserBodyBytes < worstCaseEscapedBytes)
})
