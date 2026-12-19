/**
 * Tiny local stand-in for the ElevenLabs token endpoint and Realtime Scribe
 * WebSocket. Used only by manual end-to-end verification of the installed
 * plugin; it accepts any non-empty xi-api-key and emits predictable captions.
 */
import http from 'node:http'
import crypto from 'node:crypto'

const PORT = Number(process.env.MOCK_ELEVENLABS_PORT || 48123)
const TOKEN = 'sutkn_local_mock_token'
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const FINAL_TEXT = 'Olá, isto é um teste de ditado em tempo real.'
const PARTIALS = [
  'Olá,',
  'Olá, isto é',
  'Olá, isto é um teste',
  'Olá, isto é um teste de ditado em tempo real.',
]

function sendFrame(socket, opcode, payload) {
  if (socket.destroyed) return
  const length = payload.length
  let header
  if (length < 126) {
    header = Buffer.from([0x80 | opcode, length])
  } else if (length < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(length, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(length), 2)
  }
  socket.write(Buffer.concat([header, payload]))
}

function sendJson(socket, value) {
  sendFrame(socket, 0x1, Buffer.from(JSON.stringify(value), 'utf8'))
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url && req.url.startsWith('/v1/single-use-token/realtime_scribe')) {
    const key = req.headers['xi-api-key']
    if (typeof key !== 'string' || key.trim() === '') {
      res.writeHead(401, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ detail: 'missing key' }))
      return
    }
    console.log('[mock] token issued for key length', key.length)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ token: TOKEN }))
    return
  }
  res.writeHead(404, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ detail: 'not found' }))
})

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  if (url.pathname !== '/v1/speech-to-text/realtime' || url.searchParams.get('token') !== TOKEN) {
    socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
    return
  }
  const key = req.headers['sec-websocket-key']
  if (!key) { socket.destroy(); return }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64')
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '', '',
  ].join('\r\n'))
  console.log('[mock] upgraded', JSON.stringify({
    model_id: url.searchParams.get('model_id'),
    audio_format: url.searchParams.get('audio_format'),
    commit_strategy: url.searchParams.get('commit_strategy'),
    language_code: url.searchParams.get('language_code'),
    vad_silence_threshold_secs: url.searchParams.get('vad_silence_threshold_secs'),
  }))

  let buffer = Buffer.alloc(0)
  let chunks = 0
  let partialIndex = 0
  let committed = false
  let lastCommitChunk = 0
  let audioBytes = 0

  function finish() {
    if (committed) return
    committed = true
    sendJson(socket, { message_type: 'committed_transcript', text: FINAL_TEXT })
    console.log('[mock] committed final transcript after', audioBytes, 'audio bytes')
  }

  function handleText(payload) {
    let message
    try { message = JSON.parse(payload.toString('utf8')) } catch { return }
    if (!message || message.message_type !== 'input_audio_chunk') return
    const bytes = message.audio_base_64 ? Buffer.from(message.audio_base_64, 'base64').length : 0
    audioBytes += bytes
    if (bytes > 0) {
      chunks += 1
      if (partialIndex < PARTIALS.length && chunks >= (partialIndex === 0 ? 2 : 3 + partialIndex * 2)) {
        sendJson(socket, { message_type: 'partial_transcript', text: PARTIALS[partialIndex] })
        console.log('[mock] partial', partialIndex + 1, PARTIALS[partialIndex])
        partialIndex += 1
      }
    }
    if (message.commit === true) {
      console.log('[mock] commit requested after', chunks, 'chunks')
      const delay = committed ? 120 : 260
      lastCommitChunk = chunks
      setTimeout(finish, delay)
    } else if (committed && chunks - lastCommitChunk > 8) {
      // A later manual commit (not used by the VAD default) gets a fresh final.
      committed = false
    }
    sendJson(socket, { message_type: 'partial_transcript', text: PARTIALS[Math.min(partialIndex, PARTIALS.length - 1)] })
  }

  function parse() {
    while (buffer.length >= 2) {
      const first = buffer[0]
      const second = buffer[1]
      const opcode = first & 0x0f
      const masked = (second & 0x80) !== 0
      let length = second & 0x7f
      let offset = 2
      if (length === 126) {
        if (buffer.length < 4) return
        length = buffer.readUInt16BE(2)
        offset = 4
      } else if (length === 127) {
        if (buffer.length < 10) return
        const big = buffer.readBigUInt64BE(2)
        if (big > 1048576n) { socket.destroy(); return }
        length = Number(big)
        offset = 10
      }
      let mask
      if (masked) {
        if (buffer.length < offset + 4) return
        mask = buffer.subarray(offset, offset + 4)
        offset += 4
      }
      if (buffer.length < offset + length) return
      const payload = Buffer.from(buffer.subarray(offset, offset + length))
      buffer = buffer.subarray(offset + length)
      if (masked) for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4]
      if (opcode === 0x1) handleText(payload)
      else if (opcode === 0x8) { sendFrame(socket, 0x8, payload); socket.end() }
      else if (opcode === 0x9) sendFrame(socket, 0xA, payload)
    }
  }

  socket.on('data', (chunk) => { buffer = Buffer.concat([buffer, chunk]); parse() })
  socket.on('error', () => {})
  socket.on('close', () => { console.log('[mock] websocket closed; chunks=' + chunks + ' audioBytes=' + audioBytes) })

  sendJson(socket, {
    message_type: 'session_started',
    session_id: 'local-mock-session',
    config: {
      sample_rate: 16000,
      audio_format: 'pcm_16000',
      language_code: url.searchParams.get('language_code') || null,
      commit_strategy: url.searchParams.get('commit_strategy') || 'vad',
      model_id: url.searchParams.get('model_id'),
    },
  })
})

server.listen(PORT, '127.0.0.1', () => console.log('[mock] listening on http://127.0.0.1:' + PORT))
