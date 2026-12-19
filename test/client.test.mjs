import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const directory = path.dirname(fileURLToPath(import.meta.url))
const source = fs.readFileSync(path.join(directory, '..', 'client.js'), 'utf8').replace(/\r\n/g, '\n')
const marker = "    return {\n      inject: ['slots', 'locale'],"
assert.ok(source.includes(marker), 'client export marker changed; update the instrumentation in this test')
const exposed = [
  'createResampler', 'pcm16Base64', 'realtimeUrl', 'activeInsertionText', 'combineTranscript', 'state', 'SERVER_ERROR_CODES',
]
const instrumented = source.replace(marker, `    globalThis.__vdTest = { ${exposed.join(', ')} };\n${marker}`)
let registration
const fakeWindow = {
  __ModuleLoader__: { load(value) { registration = value } },
  localStorage: { getItem() { return null }, setItem() {} },
}
new Function('window', instrumented)(fakeWindow)
const fakeReact = { createElement() {}, useState() {}, useEffect() {}, useRef() {} }
registration.factory((name) => {
  if (name === 'react') return fakeReact
  throw new Error('unexpected module ' + name)
})
const internals = globalThis.__vdTest
assert.ok(internals, 'test instrumentation did not expose helpers')

test('resamples 48 kHz speech blocks to 16 kHz continuously', () => {
  const inputRate = 48000
  const total = 24000 // 0.5 seconds
  const tone = (index) => 0.6 * Math.sin(2 * Math.PI * 440 * index / inputRate)
    + 0.25 * Math.sin(2 * Math.PI * 1100 * index / inputRate)
  const resampler = internals.createResampler(inputRate, 16000)
  const chunks = []
  for (let start = 0; start < total; start += 2048) {
    const end = Math.min(total, start + 2048)
    const block = new Float32Array(end - start)
    for (let index = start; index < end; index += 1) block[index - start] = tone(index)
    chunks.push(...resampler.push(block))
  }
  chunks.push(...resampler.flush())
  const output = Float32Array.from(chunks)
  assert.ok(Math.abs(output.length - 8000) <= 2, `expected about 8000 samples, got ${output.length}`)
  for (let index = 0; index < output.length; index += 1) {
    const expected = tone(index * (inputRate / 16000))
    assert.ok(Math.abs(output[index] - expected) < 0.03, `sample ${index}: ${output[index]} vs ${expected}`)
  }
})

test('resamples 44.1 kHz input to 16 kHz with fractional interpolation', () => {
  const inputRate = 44100
  const seconds = 0.25
  const total = Math.round(inputRate * seconds)
  const tone = (index) => 0.5 * Math.sin(2 * Math.PI * 330 * index / inputRate)
  const resampler = internals.createResampler(inputRate, 16000)
  const input = new Float32Array(total)
  for (let index = 0; index < total; index += 1) input[index] = tone(index)
  const output = Float32Array.from([...resampler.push(input), ...resampler.flush()])
  assert.ok(Math.abs(output.length - 4000) <= 2, `expected about 4000 samples, got ${output.length}`)
  for (let index = 2; index < output.length - 2; index += 1) {
    assert.ok(Math.abs(output[index] - tone(index * (inputRate / 16000))) < 0.03)
  }
})

test('keeps identical samples at 16 kHz and flush releases the lookahead sample', () => {
  const resampler = internals.createResampler(16000, 16000)
  const output = Array.from(resampler.push(Float32Array.from([0.1, 0.2, 0.3, 0.4])))
  output.push(...resampler.flush())
  assert.equal(output.length, 4)
  assert.deepEqual(output.map((value) => Math.round(value * 10)), [1, 2, 3, 4])
})

test('encodes canonical little-endian signed 16-bit PCM as base64', () => {
  const encoded = internals.pcm16Base64(Float32Array.from([0, 0.5, -0.5, 1, -1]))
  const bytes = Buffer.from(encoded, 'base64')
  assert.equal(bytes.length, 10)
  assert.equal(bytes.readInt16LE(0), 0)
  assert.equal(bytes.readInt16LE(2), 16384)
  assert.equal(bytes.readInt16LE(4), -16384)
  assert.equal(bytes.readInt16LE(6), 32767)
  assert.equal(bytes.readInt16LE(8), -32768)
  assert.equal(internals.pcm16Base64(new Float32Array(0)), '')
})

test('builds the documented realtime URL with Portuguese as the default hint', () => {
  const config = {
    realtimeUrl: 'wss://api.elevenlabs.io/v1/speech-to-text/realtime',
    modelId: 'scribe_v2_realtime',
    audioFormat: 'pcm_16000',
    commitStrategy: 'vad',
    vadSilenceThresholdSecs: 1.5,
  }
  const url = new URL(internals.realtimeUrl(config, 'sutkn_once', 'pt'))
  assert.equal(url.protocol, 'wss:')
  assert.equal(url.pathname, '/v1/speech-to-text/realtime')
  assert.equal(url.searchParams.get('model_id'), 'scribe_v2_realtime')
  assert.equal(url.searchParams.get('audio_format'), 'pcm_16000')
  assert.equal(url.searchParams.get('token'), 'sutkn_once')
  assert.equal(url.searchParams.get('commit_strategy'), 'vad')
  assert.equal(url.searchParams.get('vad_silence_threshold_secs'), '1.5')
  assert.equal(url.searchParams.get('language_code'), 'pt')
  assert.equal(new URL(internals.realtimeUrl(config, 't', 'auto')).searchParams.has('language_code'), false)
  assert.equal(new URL(internals.realtimeUrl(config, 't', 'en')).searchParams.get('language_code'), 'en')
})

test('adds a separating space only when insertion happens after existing draft content', () => {
  assert.equal(internals.activeInsertionText({ start: 0, end: 0 }, 'olá'), 'olá')
  assert.equal(internals.activeInsertionText({ start: 4, end: 4 }, 'olá'), ' olá')
  assert.equal(internals.activeInsertionText(null, 'olá'), 'olá')
})

test('keeps provisional words when combining a review transcript', () => {
  assert.equal(internals.combineTranscript('Olá,', 'isto é um teste'), 'Olá, isto é um teste')
  assert.equal(internals.combineTranscript('', 'só provisório'), 'só provisório')
  assert.equal(internals.combineTranscript('confirmado', ''), 'confirmado')
  assert.equal(internals.combineTranscript('  ', ''), '')
})

test('distinguishes a realtime usage-limit warning from an HTTP 402 token refusal', () => {
  assert.equal(internals.SERVER_ERROR_CODES.quota_exceeded, 'usage-limit')
  const en = source.slice(source.indexOf('          en: {'), source.indexOf('          pt: {'))
  const pt = source.slice(source.indexOf('          pt: {'))
  assert.ok(en.includes("'error:usage-limit'"))
  assert.ok(pt.includes("'error:usage-limit'"))
  assert.ok(pt.includes('pode ser temporário') || pt.includes('Pode ser temporário'))
  assert.ok(pt.includes('(quota_exceeded)'))
})

test('ships Portuguese as the default language and every UI error has both locale entries', () => {
  assert.equal(internals.state.language, 'pt')
  // Pull the locale dictionaries from the module source and check parity.
  const en = [...source.matchAll(/^\s{12}'?([a-zA-Z0-9:-]+)'?:/gm)].length
  assert.ok(en > 80)
  const ptIndex = source.indexOf('          pt: {')
  const enEnd = source.indexOf('          pt: {')
  assert.ok(ptIndex > 0)
  const enBlock = source.slice(source.indexOf("          en: {"), enEnd)
  const ptBlock = source.slice(ptIndex, source.indexOf("        }), 'voice-dictation: dictionaries')"))
  const keysOf = (block) => [...block.matchAll(/^\s{12}'?([a-zA-Z0-9:-]+)'?:/gm)].map((match) => match[1]).sort()
  assert.deepEqual(keysOf(ptBlock), keysOf(enBlock))
})
