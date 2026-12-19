/**
 * Host half of @local/voice-dictation.
 *
 * The browser captures microphone audio and talks directly to ElevenLabs
 * Realtime Scribe with a single-use token. This Host route keeps the real
 * ElevenLabs API key out of the page: it saves/removes the key through the
 * Harness credentials service and exchanges it for short-lived tokens.
 */
import process from 'node:process'

export const name = 'voice-dictation'
export const inject = ['webServer']

const BASE_PATH = '/local/voice-dictation'
const API_KEY_REF = 'ELEVENLABS_API_KEY'
const DEFAULT_API_BASE_URL = 'https://api.elevenlabs.io'
const DEFAULT_REALTIME_URL = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime'
const DEFAULT_MODEL_ID = 'scribe_v2_realtime'
const MAX_BODY_BYTES = 8192

function trimBaseUrl(value) {
  return String(value).replace(/\/+$/, '')
}

function resolveConfig(config = {}, env = process.env) {
  const configured = config && typeof config === 'object' ? config : {}
  const vadSilence = Number(configured.vadSilenceThresholdSecs)
  return {
    apiBaseUrl: trimBaseUrl(configured.apiBaseUrl || env.ELEVENLABS_API_BASE_URL || DEFAULT_API_BASE_URL),
    realtimeUrl: String(configured.realtimeUrl || env.ELEVENLABS_REALTIME_URL || DEFAULT_REALTIME_URL),
    modelId: String(configured.modelId || env.ELEVENLABS_STT_MODEL_ID || DEFAULT_MODEL_ID),
    commitStrategy: configured.commitStrategy === 'manual' ? 'manual' : 'vad',
    vadSilenceThresholdSecs: Number.isFinite(vadSilence) && vadSilence >= 0.3 && vadSilence <= 3
      ? vadSilence
      : 1.5,
    sampleRate: 16000,
  }
}

function errorResult(httpStatus, code) {
  return { httpStatus, body: { ok: false, error: { code } } }
}

function success(body) {
  return { httpStatus: 200, body: { ok: true, ...body } }
}

function validateApiKey(raw) {
  if (typeof raw !== 'string') return null
  const key = raw.trim()
  if (key.length < 8 || key.length > 512) return null
  if (/[\s\u0000-\u001f\u007f]/.test(key)) return null
  return key
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk) => {
      if (tooLarge) return
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += bytes.length
      if (size > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
        return
      }
      chunks.push(bytes)
    })
    req.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('body too large'), { code: 'body-too-large' }))
        return
      }
      if (size === 0) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('invalid json body'), { code: 'invalid-json' }))
          return
        }
        resolve(parsed)
      } catch {
        reject(Object.assign(new Error('invalid json body'), { code: 'invalid-json' }))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  for (const [key, value] of Object.entries(extraHeaders)) res.setHeader(key, value)
  res.end(JSON.stringify(payload))
}

function tokenFailureForStatus(status) {
  if (status === 401 || status === 403) return { httpStatus: 401, code: 'invalid-key' }
  if (status === 402) return { httpStatus: 402, code: 'quota-exceeded' }
  if (status === 429) return { httpStatus: 429, code: 'rate-limit' }
  if (status >= 500) return { httpStatus: 502, code: 'service-unavailable' }
  if (status === 404) return { httpStatus: 502, code: 'service-unavailable' }
  return { httpStatus: 502, code: 'token-failed' }
}

/**
 * Build the Host controller. Dependencies are injectable so the token route and
 * key lifecycle can be tested without touching the real credential store.
 */
export function createVoiceDictationHost(options = {}) {
  const env = options.env || process.env
  const config = resolveConfig(options.config, env)
  const fetchImpl = options.fetchImpl || ((...args) => globalThis.fetch(...args))
  const log = typeof options.log === 'function' ? options.log : () => {}

  const credentials = () => (typeof options.getCredentials === 'function'
    ? options.getCredentials()
    : options.credentials)

  async function resolveKey() {
    const store = credentials()
    if (store) {
      let hit
      try {
        hit = await store.resolve(API_KEY_REF)
      } catch (error) {
        log('could not read credentials:', error?.message || String(error))
        return { error: 'credentials-unavailable' }
      }
      const value = hit && typeof hit === 'object' && 'value' in hit ? hit.value : hit
      if (typeof value === 'string' && value.trim() !== '') return { key: value.trim(), source: 'stored' }
    }
    const fallback = env[API_KEY_REF]
    if (typeof fallback === 'string' && fallback.trim() !== '') return { key: fallback.trim(), source: 'environment' }
    return {}
  }

  async function describeStatus() {
    const store = credentials()
    if (!store) {
      const key = env[API_KEY_REF]
      const configured = typeof key === 'string' && key.trim() !== ''
      return {
        configured,
        ...(configured ? { source: 'environment' } : {}),
        writable: false,
        canStore: false,
      }
    }
    try {
      const info = await store.describe(API_KEY_REF)
      if (!info?.configured) {
        const fallback = env[API_KEY_REF]
        if (typeof fallback === 'string' && fallback.trim() !== '') {
          return { configured: true, source: 'environment', writable: info?.writable !== false, canStore: true }
        }
      }
      return {
        configured: Boolean(info?.configured),
        ...(info?.source ? { source: info.source } : {}),
        ...(info?.masked ? { masked: info.masked } : {}),
        writable: info?.writable !== false,
        canStore: true,
      }
    } catch (error) {
      log('could not describe credentials:', error?.message || String(error))
      return null
    }
  }

  async function saveKey(raw) {
    const key = validateApiKey(raw)
    if (!key) return errorResult(400, 'invalid-key-format')
    const store = credentials()
    if (!store) return errorResult(503, 'credentials-unavailable')
    // Check the key with ElevenLabs before replacing the stored credential, so
    // the configured badge always means the key was accepted for a real token.
    const verification = await requestTokenWithKey(key)
    if (verification.httpStatus !== 200) return verification
    try {
      await store.set(API_KEY_REF, key)
    } catch (error) {
      log('could not save the API key:', error?.message || String(error))
      return errorResult(500, 'key-save-failed')
    }
    const status = await describeStatus()
    return status ? success({ status }) : errorResult(500, 'key-save-failed')
  }

  async function removeKey() {
    const store = credentials()
    if (!store) return errorResult(503, 'credentials-unavailable')
    try {
      await store.unset(API_KEY_REF)
    } catch (error) {
      log('could not remove the API key:', error?.message || String(error))
      return errorResult(500, 'key-remove-failed')
    }
    const status = await describeStatus()
    return status ? success({ status }) : errorResult(500, 'key-remove-failed')
  }

  async function requestTokenWithKey(key) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)
    try {
      const response = await fetchImpl(`${config.apiBaseUrl}/v1/single-use-token/realtime_scribe`, {
        method: 'POST',
        headers: { accept: 'application/json', 'xi-api-key': key },
        signal: controller.signal,
      })
      let data = null
      try {
        data = await response.json()
      } catch {
        // A non-JSON upstream response is reported by its HTTP status below.
      }
      if (!response.ok) {
        const mapped = tokenFailureForStatus(response.status)
        log(`ElevenLabs token request failed with HTTP ${response.status}`)
        return errorResult(mapped.httpStatus, mapped.code)
      }
      if (typeof data?.token !== 'string' || data.token.trim() === '') {
        log('ElevenLabs token response contained no token')
        return errorResult(502, 'invalid-token-response')
      }
      return success({ token: data.token })
    } catch (error) {
      if (error?.name === 'AbortError') return errorResult(504, 'timeout')
      log('could not reach ElevenLabs:', error?.message || String(error))
      return errorResult(502, 'network-error')
    } finally {
      clearTimeout(timeout)
    }
  }

  async function createToken() {
    const resolved = await resolveKey()
    if (resolved.error) return errorResult(503, resolved.error)
    if (!resolved.key) return errorResult(400, 'missing-key')
    return requestTokenWithKey(resolved.key)
  }

  async function route(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://voice-dictation.local')
      const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname
      const method = (req.method || 'GET').toUpperCase()

      if (path === `${BASE_PATH}/config`) {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed' } }, { allow: 'GET' })
          return
        }
        sendJson(res, 200, {
          ok: true,
          config: {
            realtimeUrl: config.realtimeUrl,
            modelId: config.modelId,
            commitStrategy: config.commitStrategy,
            vadSilenceThresholdSecs: config.vadSilenceThresholdSecs,
            sampleRate: config.sampleRate,
            audioFormat: 'pcm_16000',
          },
        })
        return
      }

      if (path === `${BASE_PATH}/status`) {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed' } }, { allow: 'GET' })
          return
        }
        const status = await describeStatus()
        if (!status) {
          sendJson(res, 503, { ok: false, error: { code: 'credentials-unavailable' } })
          return
        }
        sendJson(res, 200, { ok: true, status })
        return
      }

      if (path === `${BASE_PATH}/key`) {
        if (method === 'POST') {
          let body
          try {
            body = await readJsonBody(req)
          } catch (error) {
            sendJson(res, error.code === 'body-too-large' ? 413 : 400, {
              ok: false,
              error: { code: error.code || 'invalid-json' },
            })
            return
          }
          const result = await saveKey(body.key)
          sendJson(res, result.httpStatus, result.body)
          return
        }
        if (method === 'DELETE') {
          const result = await removeKey()
          sendJson(res, result.httpStatus, result.body)
          return
        }
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed' } }, { allow: 'POST, DELETE' })
        return
      }

      if (path === `${BASE_PATH}/token`) {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed' } }, { allow: 'POST' })
          return
        }
        const result = await createToken()
        sendJson(res, result.httpStatus, result.body)
        return
      }

      sendJson(res, 404, { ok: false, error: { code: 'not-found' } })
    } catch (error) {
      log('route failed:', error?.message || String(error))
      if (!res.writableEnded) sendJson(res, 500, { ok: false, error: { code: 'internal-error' } })
    }
  }

  return {
    config: {
      realtimeUrl: config.realtimeUrl,
      modelId: config.modelId,
      commitStrategy: config.commitStrategy,
      vadSilenceThresholdSecs: config.vadSilenceThresholdSecs,
      sampleRate: config.sampleRate,
      audioFormat: 'pcm_16000',
    },
    describeStatus,
    saveKey,
    removeKey,
    createToken,
    handle: route,
  }
}

export function apply(ctx, config = {}) {
  const host = createVoiceDictationHost({
    config,
    getCredentials: () => ctx.get('credentials'),
    fetchImpl: (...args) => globalThis.fetch(...args),
    log: (...args) => ctx.logger?.warn?.(...args),
  })
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: BASE_PATH,
    auth: 'required',
    handler: host.handle,
  }))
}
