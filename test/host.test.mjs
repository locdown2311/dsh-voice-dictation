import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { createVoiceDictationHost } from '../index.js'

function memoryStore(initial) {
  let value = initial
  return {
    resolve: async () => (value ? { value, source: 'file' } : undefined),
    describe: async () => (value
      ? { configured: true, source: 'file', writable: true, masked: 'sk_…cdef' }
      : { configured: false, writable: true }),
    set: async (_ref, next) => { value = next },
    unset: async () => { value = undefined },
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function tokenFetch(token = 'sutkn_test_token') {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    if (token instanceof Error) throw token
    return jsonResponse({ token })
  }
  return { calls, fetchImpl }
}

test('exchanges the stored key for a single-use realtime_scribe token without exposing it', async () => {
  const store = memoryStore('sk_secret_value_123456')
  const { calls, fetchImpl } = tokenFetch('sutkn_once')
  const host = createVoiceDictationHost({ credentials: store, env: {}, fetchImpl })
  const result = await host.createToken()
  assert.equal(result.httpStatus, 200)
  assert.deepEqual(result.body, { ok: true, token: 'sutkn_once' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.headers['xi-api-key'], 'sk_secret_value_123456')
  assert.equal(calls[0].init.body, undefined)
  assert.equal(JSON.stringify(result.body).includes('sk_secret'), false)
  assert.equal(JSON.stringify(await host.describeStatus()).includes('sk_secret'), false)
})

test('uses ELEVENLABS_API_KEY from the environment when no credential record exists', async () => {
  const { calls, fetchImpl } = tokenFetch('tok_env')
  const host = createVoiceDictationHost({ credentials: memoryStore(undefined), env: { ELEVENLABS_API_KEY: 'sk_env_value' }, fetchImpl })
  const status = await host.describeStatus()
  assert.equal(status.configured, true)
  assert.equal(status.source, 'environment')
  assert.equal((await host.createToken()).body.token, 'tok_env')
  assert.equal(calls[0].init.headers['xi-api-key'], 'sk_env_value')
})

test('reports missing keys without calling ElevenLabs', async () => {
  const { calls, fetchImpl } = tokenFetch()
  const host = createVoiceDictationHost({ credentials: memoryStore(undefined), env: {}, fetchImpl })
  const result = await host.createToken()
  assert.equal(result.httpStatus, 400)
  assert.equal(result.body.error.code, 'missing-key')
  assert.equal(calls.length, 0)
})

test('maps upstream HTTP failures without leaking upstream bodies', async () => {
  const cases = [
    [401, 401, 'invalid-key'],
    [403, 401, 'invalid-key'],
    [402, 402, 'quota-exceeded'],
    [429, 429, 'rate-limit'],
    [500, 502, 'service-unavailable'],
    [503, 502, 'service-unavailable'],
    [400, 502, 'token-failed'],
  ]
  for (const [upstream, expectedHttp, expectedCode] of cases) {
    const fetchImpl = async () => jsonResponse({ detail: 'private upstream diagnostic' }, upstream)
    const host = createVoiceDictationHost({ credentials: memoryStore('sk_valid_looking_key'), env: {}, fetchImpl })
    const result = await host.createToken()
    assert.equal(result.httpStatus, expectedHttp, `HTTP for upstream ${upstream}`)
    assert.equal(result.body.error.code, expectedCode)
    assert.equal(JSON.stringify(result.body).includes('private upstream'), false)
  }
})

test('reports network errors, timeouts and malformed token responses', async () => {
  const network = Object.assign(new Error('offline'), { code: 'ENETUNREACH' })
  const hostNetwork = createVoiceDictationHost({ credentials: memoryStore('sk_valid_looking_key'), env: {}, fetchImpl: tokenFetch(network).fetchImpl })
  assert.equal((await hostNetwork.createToken()).body.error.code, 'network-error')

  const abort = Object.assign(new Error('aborted'), { name: 'AbortError' })
  const hostAbort = createVoiceDictationHost({ credentials: memoryStore('sk_valid_looking_key'), env: {}, fetchImpl: tokenFetch(abort).fetchImpl })
  assert.equal((await hostAbort.createToken()).body.error.code, 'timeout')

  const hostMalformed = createVoiceDictationHost({ credentials: memoryStore('sk_valid_looking_key'), env: {}, fetchImpl: async () => jsonResponse({ nope: true }) })
  assert.equal((await hostMalformed.createToken()).body.error.code, 'invalid-token-response')
})

test('saves only trimmed, plausible API keys and removes them again', async () => {
  const store = memoryStore(undefined)
  const host = createVoiceDictationHost({ credentials: store, env: {}, fetchImpl: tokenFetch().fetchImpl })
  for (const invalid of ['', '   ', 'short', 'sk_has space_1234', 'sk_line\nbreak_1234', 'x'.repeat(513), null, 42]) {
    const result = await host.saveKey(invalid)
    assert.equal(result.httpStatus, 400)
    assert.equal(result.body.error.code, 'invalid-key-format')
  }
  const saved = await host.saveKey('  sk_saved_value_1234  ')
  assert.equal(saved.httpStatus, 200)
  assert.equal(saved.body.status.configured, true)
  assert.equal(saved.body.status.source, 'file')
  assert.equal(JSON.stringify(saved.body).includes('sk_saved_value'), false)
  assert.equal((await store.resolve()).value, 'sk_saved_value_1234')

  const removed = await host.removeKey()
  assert.equal(removed.httpStatus, 200)
  assert.equal(removed.body.status.configured, false)
  assert.equal((await store.resolve()), undefined)
})

test('validates a candidate key with ElevenLabs before replacing the stored key', async () => {
  const store = memoryStore('sk_previous_valid_key')
  let calls = 0
  const host = createVoiceDictationHost({
    credentials: store,
    env: {},
    fetchImpl: async (_url, init) => {
      calls += 1
      assert.equal(init.headers['xi-api-key'], 'sk_candidate_key_1234')
      return jsonResponse({ detail: 'invalid api key' }, 401)
    },
  })
  const result = await host.saveKey('sk_candidate_key_1234')
  assert.equal(calls, 1)
  assert.equal(result.httpStatus, 401)
  assert.equal(result.body.error.code, 'invalid-key')
  assert.equal((await store.resolve()).value, 'sk_previous_valid_key', 'a rejected candidate must not overwrite the stored key')

  await host.saveKey('sk_candidate_key_1234')
  assert.equal(calls, 2, 'each save attempt validates exactly once')
})

test('reports credential-store failures with stable error codes', async () => {
  const broken = {
    resolve: async () => { throw new Error('disk error') },
    describe: async () => { throw new Error('disk error') },
    set: async () => { throw new Error('disk error') },
    unset: async () => { throw new Error('disk error') },
  }
  const logs = []
  const host = createVoiceDictationHost({ credentials: broken, env: { ELEVENLABS_API_KEY: '' }, fetchImpl: tokenFetch().fetchImpl, log: (line) => logs.push(line) })
  assert.equal(await host.describeStatus(), null)
  assert.equal((await host.createToken()).body.error.code, 'credentials-unavailable')
  assert.equal((await host.saveKey('sk_some_valid_key')).body.error.code, 'key-save-failed')
  assert.equal((await host.removeKey()).body.error.code, 'key-remove-failed')
  assert.ok(logs.length >= 3)
})

test('serve routes enforce auth policy and answer through the normal Host handler', async () => {
  const store = memoryStore(undefined)
  const seen = []
  const host = createVoiceDictationHost({
    credentials: store,
    env: {},
    config: {
      apiBaseUrl: 'http://mock.local/',
      realtimeUrl: 'ws://mock.local/realtime',
      modelId: 'scribe_v2_realtime',
      commitStrategy: 'manual',
      vadSilenceThresholdSecs: 2,
    },
    fetchImpl: async (url, init) => {
      seen.push({ url, init })
      return jsonResponse({ token: 'tok_route' })
    },
  })
  const server = http.createServer((req, res) => { host.handle(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    const config = await (await fetch(`${origin}/local/voice-dictation/config`)).json()
    assert.equal(config.ok, true)
    assert.equal(config.config.realtimeUrl, 'ws://mock.local/realtime')
    assert.equal(config.config.commitStrategy, 'manual')
    assert.equal(config.config.vadSilenceThresholdSecs, 2)

    const initial = await (await fetch(`${origin}/local/voice-dictation/status`)).json()
    assert.equal(initial.status.configured, false)

    const missing = await fetch(`${origin}/local/voice-dictation/token`, { method: 'POST' })
    assert.equal(missing.status, 400)
    assert.equal((await missing.json()).error.code, 'missing-key')

    const saved = await (await fetch(`${origin}/local/voice-dictation/key`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'sk_route_value_1234' }),
    })).json()
    assert.equal(saved.status.configured, true)

    const token = await (await fetch(`${origin}/local/voice-dictation/token`, { method: 'POST' })).json()
    assert.deepEqual(token, { ok: true, token: 'tok_route' })
    assert.equal(seen[0].url, 'http://mock.local/v1/single-use-token/realtime_scribe')

    const method = await fetch(`${origin}/local/voice-dictation/token`)
    assert.equal(method.status, 405)
    assert.equal((await method.json()).error.code, 'method-not-allowed')

    const missingRoute = await fetch(`${origin}/local/voice-dictation/nope`)
    assert.equal(missingRoute.status, 404)

    const badJson = await fetch(`${origin}/local/voice-dictation/key`, { method: 'POST', body: '{bad' })
    assert.equal(badJson.status, 400)
    assert.equal((await badJson.json()).error.code, 'invalid-json')

    const tooLarge = await fetch(`${origin}/local/voice-dictation/key`, { method: 'POST', body: JSON.stringify({ key: 'x'.repeat(9000) }) })
    assert.equal(tooLarge.status, 413)
    assert.equal((await tooLarge.json()).error.code, 'body-too-large')

    const removed = await (await fetch(`${origin}/local/voice-dictation/key`, { method: 'DELETE' })).json()
    assert.equal(removed.status.configured, false)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('apply registers an authenticated prefix route as an effect', () => {
  let registered
  let disposed = false
  let effectDisposer
  const ctx = {
    get: () => undefined,
    webServer: { register: (value) => { registered = value; return () => { disposed = true } } },
    effect: (callback) => { effectDisposer = callback() },
  }
  return import('../index.js').then(({ apply }) => {
    apply(ctx, {})
    assert.equal(registered.kind, 'prefix')
    assert.equal(registered.path, '/local/voice-dictation')
    assert.equal(registered.auth, 'required')
    assert.equal(typeof registered.handler, 'function')
    assert.equal(typeof effectDisposer, 'function')
    effectDisposer()
    assert.equal(disposed, true)
  })
})

test('declares support for the DSH 0.4 alpha release line in its package manifest', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(manifest.version, '2.1.0')
  assert.equal(manifest.engines.dsh, '^0.4.0-alpha.1')
})
