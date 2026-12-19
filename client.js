window.__ModuleLoader__.load({
  id: '@local/voice-dictation',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React

    const API_BASE = '/local/voice-dictation'
    const STORAGE_LANGUAGE = 'voice-dictation.language'
    const STYLE_ID = 'voice-dictation-styles'
    const BUSY_PHASES = new Set(['requesting', 'connecting', 'listening', 'stopping'])

    const LANGUAGES = [
      { code: 'pt', label: 'Português (Brasil e Portugal)' },
      { code: 'auto', label: 'Detectar automaticamente' },
      { code: 'en', label: 'English' },
      { code: 'es', label: 'Español' },
      { code: 'fr', label: 'Français' },
      { code: 'de', label: 'Deutsch' },
      { code: 'it', label: 'Italiano' },
      { code: 'ja', label: '日本語' },
      { code: 'ko', label: '한국어' },
      { code: 'zh', label: '中文' },
      { code: 'ar', label: 'العربية' },
      { code: 'ru', label: 'Русский' },
      { code: 'hi', label: 'हिन्दी' },
      { code: 'tr', label: 'Türkçe' },
      { code: 'nl', label: 'Nederlands' },
      { code: 'pl', label: 'Polski' },
      { code: 'sv', label: 'Svenska' },
      { code: 'id', label: 'Bahasa Indonesia' },
      { code: 'vi', label: 'Tiếng Việt' },
      { code: 'th', label: 'ไทย' },
      { code: 'uk', label: 'Українська' },
      { code: 'he', label: 'עברית' },
      { code: 'fa', label: 'فارسی' },
      { code: 'ms', label: 'Bahasa Melayu' },
      { code: 'cs', label: 'Čeština' },
      { code: 'ro', label: 'Română' },
      { code: 'el', label: 'Ελληνικά' },
      { code: 'hu', label: 'Magyar' },
      { code: 'fi', label: 'Suomi' },
      { code: 'da', label: 'Dansk' },
      { code: 'no', label: 'Norsk' },
    ]

    const CSS = `
.vd-controls { display: inline-flex; align-items: center; gap: 1px; }
.vd-btn, .vd-more, .vd-close, .vd-button {
  font: inherit; -webkit-tap-highlight-color: transparent;
}
.vd-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 30px; height: 30px; padding: 0; border-radius: 8px;
  border: 1px solid transparent; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer;
  transition: background 120ms ease, color 120ms ease, box-shadow 160ms ease;
}
.vd-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.vd-btn[data-active="true"] { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.vd-btn[data-active="true"]:hover:not(:disabled) { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); filter: brightness(1.06); }
.vd-btn[data-phase="listening"] { box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.vd-more {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 30px; padding: 0; border-radius: 7px;
  border: 1px solid transparent; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer; opacity: .9;
  transition: background 120ms ease, color 120ms ease, opacity 120ms ease;
}
.vd-more[data-open="true"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); opacity: 1; }
.vd-more:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); opacity: 1; }
.vd-btn:disabled, .vd-more:disabled { opacity: .45; cursor: not-allowed; }
.vd-btn:focus-visible, .vd-more:focus-visible, .vd-close:focus-visible, .vd-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
}
.vd-panel {
  position: relative; box-sizing: border-box; width: 100%; max-width: 760px; margin: 0 auto 8px;
  padding: 11px 12px 12px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 13px; line-height: 1.45; overflow: hidden; outline: none;
}
.vd-panel.vd-panel { display: block; flex: 0 0 auto; }
.vd-panel.vd-settings {
  width: min(400px, 100%); max-width: 400px;
  margin-left: auto; margin-right: max(0px, calc((100% - 760px) / 2));
}
.vd-panel.vd-live-panel {
  width: min(540px, 100%); max-width: 540px;
  margin-left: auto; margin-right: max(0px, calc((100% - 760px) / 2));
}
.vd-settings .vd-key-state { flex-basis: 100%; }
.vd-panel:focus-visible { border-color: var(--dsw-alias-brand-primary); }
.vd-sr-only {
  position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important;
  margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important; border: 0 !important;
}
.vd-live { display: grid; gap: 8px; }
.vd-progress {
  position: absolute; inset: 0 0 auto 0; height: 2px; overflow: hidden;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
}
.vd-progress::after {
  content: ""; position: absolute; top: 0; left: -38%; width: 38%; height: 100%;
  border-radius: 2px; background: var(--dsw-alias-brand-primary);
  animation: vd-slide 1.35s ease-in-out infinite;
}
@keyframes vd-slide { from { left: -38%; } to { left: 100%; } }
.vd-live-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-height: 24px; padding-top: 1px; }
.vd-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.vd-dot[data-phase="listening"] { background: var(--dsw-alias-state-error-primary); animation: vd-pulse 1.25s ease-in-out infinite; }
.vd-dot[data-phase="requesting"], .vd-dot[data-phase="connecting"], .vd-dot[data-phase="stopping"] {
  background: var(--dsw-alias-state-warn-primary); animation: vd-pulse 1.1s ease-in-out infinite;
}
@keyframes vd-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .32; } }
.vd-status { font-size: 12.5px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.vd-bars { display: inline-flex; align-items: center; justify-content: center; gap: 2px; height: 22px; margin-left: 1px; }
.vd-bars i { display: block; width: 2.5px; height: 11px; border-radius: 2px; background: var(--dsw-alias-brand-primary); transition: height 90ms linear; }
.vd-bars[data-animate="true"] i { animation: vd-bounce .82s ease-in-out infinite; }
.vd-bars[data-animate="true"] i:nth-child(2) { animation-delay: .11s; }
.vd-bars[data-animate="true"] i:nth-child(3) { animation-delay: .22s; }
.vd-bars[data-animate="true"] i:nth-child(4) { animation-delay: .33s; }
.vd-bars[data-animate="true"] i:nth-child(5) { animation-delay: .44s; }
@keyframes vd-bounce { 0%, 100% { transform: scaleY(.42); } 50% { transform: scaleY(1); } }
.vd-time { margin-left: auto; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.vd-transcript {
  box-sizing: border-box; width: 100%; min-height: 40px; max-height: 118px; overflow-y: auto;
  padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-size: 13px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere;
  scrollbar-width: thin;
}
.vd-placeholder { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vd-final { color: var(--dsw-alias-label-primary); }
.vd-interim { color: var(--dsw-alias-label-secondary); font-style: italic; }
.vd-caret {
  display: inline-block; width: 1.5px; height: 1em; margin-left: 2px; vertical-align: -2px;
  border-radius: 1px; background: var(--dsw-alias-brand-primary); animation: vd-blink 1.05s steps(1) infinite;
}
@keyframes vd-blink { 0%, 55% { opacity: 1; } 56%, 100% { opacity: 0; } }
.vd-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 24px; margin-bottom: 7px; }
.vd-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.vd-close {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0; border-radius: 7px; border: none;
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.vd-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.vd-banner {
  display: block; box-sizing: border-box; margin: 0 0 8px; padding: 7px 9px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.45;
}
.vd-banner[data-tone="error"] {
  color: var(--dsw-alias-label-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 58%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 13%, transparent);
}
.vd-banner[data-tone="success"] {
  color: var(--dsw-alias-label-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, transparent);
}
.vd-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
.vd-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  box-sizing: border-box; min-height: 32px; padding: 5px 11px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2); background: transparent;
  color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.25; cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, filter 120ms ease;
}
.vd-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.vd-button[data-variant="primary"] {
  background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-base); font-weight: 500;
}
.vd-button[data-variant="primary"]:hover:not(:disabled) { background: var(--dsw-alias-brand-primary); filter: brightness(1.06); }
.vd-button:disabled { opacity: .55; cursor: not-allowed; }
.vd-button[data-danger="true"] { border-color: var(--dsw-alias-state-error-primary); }
.vd-fields { display: grid; gap: 9px; margin-top: 9px; }
.vd-field { display: grid; gap: 4px; }
.vd-label { display: block; font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.vd-select, .vd-input {
  box-sizing: border-box; width: 100%; height: 33px; padding: 0 9px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none;
}
.vd-select { cursor: pointer; }
.vd-select:focus-visible, .vd-input:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}
.vd-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .85; }
.vd-key { display: grid; gap: 6px; }
.vd-key-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; min-height: 32px; }
.vd-key-state { display: inline-flex; align-items: center; gap: 6px; flex: 1 1 180px; min-width: 0; font-size: 12px; color: var(--dsw-alias-label-primary); }
.vd-key-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }
.vd-key-dot[data-configured="false"] { background: var(--dsw-alias-state-idle-primary); }
.vd-key-help { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.5; }
.vd-key-form { display: flex; flex-wrap: wrap; gap: 6px; align-items: stretch; }
.vd-key-form .vd-input { flex: 1 1 190px; width: auto; min-width: 0; }
.vd-link { color: var(--dsw-alias-brand-primary); font-size: 11.5px; line-height: 1.4; text-decoration: underline; text-underline-offset: 2px; width: fit-content; }
.vd-link:hover { text-decoration-thickness: 2px; }
.vd-saved { color: var(--dsw-alias-state-success-primary); font-size: 11.5px; }
.vd-error-text {
  color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 500; line-height: 1.45;
  border-left: 2px solid var(--dsw-alias-state-error-primary); padding-left: 6px;
}
.vd-key-status-line { font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.45; }
@media (max-width: 520px) {
  .vd-panel { padding: 10px; }
  .vd-time { display: none; }
  .vd-live-head { gap: 6px; }
  .vd-button { padding-left: 8px; padding-right: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .vd-progress { display: none; }
  .vd-dot, .vd-bars i, .vd-caret { animation: none !important; }
}
`

    const runtime = { disposed: false }
    const listeners = new Set()

    function readSavedLanguage() {
      try {
        const saved = window.localStorage.getItem(STORAGE_LANGUAGE)
        if (typeof saved === 'string' && LANGUAGES.some((item) => item.code === saved)) return saved
      } catch { /* Storage can be disabled; Portuguese remains the default. */ }
      return 'pt'
    }

    const state = {
      phase: 'idle',
      panelOpen: false,
      language: typeof window !== 'undefined' ? readSavedLanguage() : 'pt',
      finalText: '',
      interimText: '',
      error: null,
      notice: null,
      audioLevel: 0,
      startedAt: null,
      status: null,
      statusLoading: false,
      statusError: null,
      showKeyForm: false,
      keySaveState: 'idle',
      keyError: null,
      copied: false,
      copyError: false,
      confirmDiscard: false,
    }

    function update(patch) {
      if (runtime.disposed) return
      Object.assign(state, patch)
      for (const listener of [...listeners]) {
        try { listener() } catch (error) { console.error('voice-dictation: listener failed', error) }
      }
    }

    function subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }

    function useVoiceState() {
      const [, force] = useState(0)
      useEffect(() => subscribe(() => force((value) => value + 1)), [])
      return state
    }

    function isBusy(phase) { return BUSY_PHASES.has(phase) }

    function codeOf(error, fallback) {
      return error && typeof error.code === 'string' ? error.code : fallback
    }

    function combineTranscript(finalText, interimText) {
      const confirmed = typeof finalText === 'string' ? finalText.trim() : ''
      const provisional = typeof interimText === 'string' ? interimText.trim() : ''
      if (!confirmed) return provisional
      if (!provisional) return confirmed
      return confirmed + ' ' + provisional
    }

    async function api(path, options = {}) {
      let response
      try {
        response = await fetch(API_BASE + path, {
          method: options.method || 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: options.body ? { 'content-type': 'application/json' } : undefined,
          body: options.body ? JSON.stringify(options.body) : undefined,
        })
      } catch {
        throw Object.assign(new Error('host unavailable'), { code: 'host-unavailable' })
      }
      let data = null
      try { data = await response.json() } catch { /* Non-JSON means the Host route did not answer. */ }
      if (!response.ok || !data || data.ok === false) {
        const code = data && data.error && typeof data.error.code === 'string'
          ? data.error.code
          : (response.status === 404 ? 'host-unavailable' : 'host-error')
        throw Object.assign(new Error(code), { code })
      }
      return data
    }

    /* ------------------------------------------------------------------ *
     * Host status and settings                                           *
     * ------------------------------------------------------------------ */

    let statusPromise = null

    function refreshStatus() {
      if (statusPromise) return statusPromise
      update({ statusLoading: true, statusError: null })
      const request = api('/status').then((data) => {
        update({ status: data.status, statusError: null, statusLoading: false })
        return data.status
      }).catch((error) => {
        const code = codeOf(error, 'host-unavailable')
        update({ status: null, statusError: code, statusLoading: false })
        return null
      }).finally(() => {
        if (statusPromise === request) statusPromise = null
      })
      statusPromise = request
      return request
    }

    async function saveApiKey(raw) {
      if (state.keySaveState === 'saving') return
      update({ keySaveState: 'saving', keyError: null })
      try {
        const data = await api('/key', { method: 'POST', body: { key: raw } })
        const keyRelated = ['missing-key', 'invalid-key', 'invalid-key-format', 'credentials-unavailable'].includes(state.error)
        update({
          status: data.status,
          keySaveState: 'saved',
          keyError: null,
          showKeyForm: false,
          ...(keyRelated ? { error: null } : {}),
        })
      } catch (error) {
        update({ keySaveState: 'idle', keyError: codeOf(error, 'key-save-failed') })
      }
    }

    async function removeApiKey() {
      if (state.keySaveState === 'saving') return
      update({ keySaveState: 'saving', keyError: null })
      try {
        const data = await api('/key', { method: 'DELETE' })
        const keyRelated = ['missing-key', 'invalid-key', 'invalid-key-format', 'credentials-unavailable'].includes(state.error)
        update({
          status: data.status, keySaveState: 'saved', keyError: null, showKeyForm: false,
          ...(keyRelated ? { error: null } : {}),
        })
      } catch (error) {
        update({ keySaveState: 'idle', keyError: codeOf(error, 'key-remove-failed') })
      }
    }

    function setLanguage(code) {
      if (!LANGUAGES.some((item) => item.code === code)) return
      try { window.localStorage.setItem(STORAGE_LANGUAGE, code) } catch { /* preference still applies for this page */ }
      update({ language: code })
    }

    /* ------------------------------------------------------------------ *
     * Audio capture and resampling                                       *
     * ------------------------------------------------------------------ */

    function createResampler(inputRate, outputRate) {
      const ratio = inputRate / outputRate
      let buffer = new Float32Array(0)
      let bufferStart = 0
      let nextPosition = 0

      function push(input) {
        const joined = new Float32Array(buffer.length + input.length)
        joined.set(buffer)
        joined.set(input, buffer.length)
        buffer = joined
        const out = []
        while (nextPosition + 1 < bufferStart + buffer.length) {
          const lower = Math.floor(nextPosition)
          const fraction = nextPosition - lower
          const index = lower - bufferStart
          out.push(buffer[index] * (1 - fraction) + buffer[index + 1] * fraction)
          nextPosition += ratio
        }
        const drop = Math.min(buffer.length - 1, Math.max(0, Math.floor(nextPosition) - bufferStart))
        if (drop > 0) {
          buffer = buffer.slice(drop)
          bufferStart += drop
        }
        return out.length > 0 ? Float32Array.from(out) : new Float32Array(0)
      }

      function flush() {
        const out = []
        const lastGlobalIndex = bufferStart + buffer.length - 1
        while (nextPosition <= lastGlobalIndex + 1e-9) {
          const lower = Math.floor(nextPosition)
          const fraction = nextPosition - lower
          const index = lower - bufferStart
          if (index + 1 < buffer.length) out.push(buffer[index] * (1 - fraction) + buffer[index + 1] * fraction)
          else if (buffer.length > 0) out.push(buffer[buffer.length - 1])
          nextPosition += ratio
        }
        return Float32Array.from(out)
      }

      return { push, flush }
    }

    function pcm16Base64(samples) {
      if (!samples || samples.length === 0) return ''
      const buffer = new ArrayBuffer(samples.length * 2)
      const view = new DataView(buffer)
      for (let index = 0; index < samples.length; index += 1) {
        let value = samples[index]
        if (!Number.isFinite(value)) value = 0
        value = Math.max(-1, Math.min(1, value))
        view.setInt16(index * 2, value < 0 ? Math.round(value * 32768) : Math.round(value * 32767), true)
      }
      const bytes = new Uint8Array(buffer)
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 0x8000))
      }
      return btoa(binary)
    }

    /** Capture mono PCM in 100 ms frames. The ScriptProcessor keeps running while connected to a zero-gain sink. */
    function createCapture(stream, config, onFrame, onLevel) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext
      if (!AudioCtor) throw Object.assign(new Error('Web Audio unavailable'), { code: 'audio-context-failed' })
      let context
      try {
        context = new AudioCtor({ sampleRate: config.sampleRate || 16000 })
      } catch {
        try { context = new AudioCtor() } catch {
          throw Object.assign(new Error('Could not open audio context'), { code: 'audio-context-failed' })
        }
      }
      let source, processor, sink
      try {
        source = context.createMediaStreamSource(stream)
        processor = context.createScriptProcessor(2048, 1, 1)
        sink = context.createGain()
        sink.gain.value = 0
        source.connect(processor)
        processor.connect(sink)
        sink.connect(context.destination)
      } catch {
        try { context.close?.().catch?.(() => {}) } catch { /* already closed */ }
        throw Object.assign(new Error('Could not build audio graph'), { code: 'audio-context-failed' })
      }
      try {
        const resuming = context.resume?.()
        if (resuming && typeof resuming.catch === 'function') resuming.catch(() => {})
      } catch { /* resume errors surface through silence or the graph failure path */ }

      const outputRate = config.sampleRate || 16000
      const resampler = createResampler(context.sampleRate || outputRate, outputRate)
      const frameLength = Math.round(outputRate * 0.1)
      let frame = new Float32Array(frameLength)
      let offset = 0
      let stopped = false

      function push(samples) {
        let index = 0
        while (index < samples.length) {
          const take = Math.min(frameLength - offset, samples.length - index)
          frame.set(samples.subarray(index, index + take), offset)
          offset += take
          index += take
          if (offset === frameLength) {
            const finished = frame
            frame = new Float32Array(frameLength)
            offset = 0
            onFrame(finished)
          }
        }
      }

      processor.onaudioprocess = (event) => {
        if (stopped) return
        const input = event.inputBuffer.getChannelData(0)
        let energy = 0
        for (let index = 0; index < input.length; index += 1) energy += input[index] * input[index]
        onLevel(Math.sqrt(energy / Math.max(1, input.length)))
        try {
          const resampled = resampler.push(input)
          if (resampled.length > 0) push(resampled)
        } catch (error) {
          console.error('voice-dictation: resampling failed', error)
        }
      }

      return {
        flushRemainder() {
          if (stopped) return null
          const tail = resampler.flush()
          if (tail.length > 0) push(tail)
          if (offset > 0) {
            const remainder = frame.slice(0, offset)
            offset = 0
            return remainder
          }
          return null
        },
        stop() {
          if (stopped) return
          stopped = true
          processor.onaudioprocess = null
          try { source.disconnect() } catch { /* disconnected already */ }
          try { processor.disconnect() } catch { /* disconnected already */ }
          try { sink.disconnect() } catch { /* disconnected already */ }
          try { const closing = context.close?.(); if (closing && closing.catch) closing.catch(() => {}) } catch { /* already closed */ }
        },
      }
    }

    /* ------------------------------------------------------------------ *
     * Realtime Scribe controller                                         *
     * ------------------------------------------------------------------ */

    let current = null
    let sessionSequence = 0
    let pendingInsertActions = null

    function activeInsertionText(span, text) {
      return span && typeof span.start === 'number' && span.start > 0 ? ' ' + text : text
    }

    function realtimeUrl(config, token, language) {
      const url = new URL(config.realtimeUrl)
      url.searchParams.set('model_id', config.modelId)
      url.searchParams.set('audio_format', config.audioFormat || 'pcm_16000')
      url.searchParams.set('token', token)
      url.searchParams.set('commit_strategy', config.commitStrategy || 'vad')
      if (typeof config.vadSilenceThresholdSecs === 'number') {
        url.searchParams.set('vad_silence_threshold_secs', String(config.vadSilenceThresholdSecs))
      }
      if (language && language !== 'auto') url.searchParams.set('language_code', language)
      return url.toString()
    }

    function liveWebSocket(session) {
      return session.ws && session.ws.readyState === 1
    }

    function sendAudio(session, base64, commit) {
      if (!liveWebSocket(session)) return false
      try {
        session.ws.send(JSON.stringify({
          message_type: 'input_audio_chunk',
          audio_base_64: base64,
          commit: Boolean(commit),
          sample_rate: 16000,
        }))
        return true
      } catch {
        return false
      }
    }

    function disposeSession(session) {
      if (!session) return
      clearTimeout(session.openTimer)
      clearTimeout(session.finishFallback)
      clearTimeout(session.quietTimer)
      session.openTimer = null
      session.finishFallback = null
      session.quietTimer = null
      if (session.capture) {
        try { session.capture.stop() } catch { /* already stopped */ }
        session.capture = null
      }
      if (session.stream) {
        try { session.stream.getTracks().forEach((track) => track.stop()) } catch { /* already stopped */ }
        session.stream = null
      }
      if (session.ws) {
        try {
          session.ws.onopen = null
          session.ws.onmessage = null
          session.ws.onerror = null
          session.ws.onclose = null
        } catch { /* detached already */ }
        try { session.ws.close() } catch { /* already closing */ }
        session.ws = null
      }
      session.queue.length = 0
      if (current === session) current = null
    }

    function hintForPhase(phase, t) {
      if (phase === 'requesting' || phase === 'connecting') return t('connectingHint')
      if (phase === 'stopping') return t('stoppingHint')
      return t('listeningHint')
    }

    function abortSession(session, code) {
      if (!session || session.finished || session.failed) return
      session.failed = true
      const confirmed = state.finalText.trim()
      const provisional = state.interimText.trim()
      const hasText = Boolean(confirmed || provisional)
      const actions = session.actions
      disposeSession(session)
      if (hasText && actions) pendingInsertActions = actions
      const showKeyForm = code === 'invalid-key' || code === 'missing-key' ? true : state.showKeyForm
      update({
        phase: hasText ? 'review' : 'idle',
        finalText: confirmed,
        interimText: provisional,
        audioLevel: 0,
        startedAt: null,
        panelOpen: true,
        error: code,
        notice: null,
        copied: false,
        copyError: false,
        confirmDiscard: false,
        showKeyForm,
        keySaveState: 'idle',
        keyError: null,
      })
    }

    function finishSession(session) {
      if (!session || session.finished || session.failed || current !== session) return
      session.finished = true
      const text = combineTranscript(state.finalText, state.interimText)
      const actions = session.actions
      const insertion = session.insertion
      disposeSession(session)
      if (!text) {
        pendingInsertActions = null
        update({
          phase: 'idle',
          finalText: '',
          interimText: '',
          audioLevel: 0,
          startedAt: null,
          panelOpen: true,
          error: null,
          notice: 'no-speech',
          copied: false,
          copyError: false,
          confirmDiscard: false,
        })
        return
      }
      let inserted = false
      try { inserted = Boolean(actions.insertText(activeInsertionText(insertion, text), insertion)) } catch { inserted = false }
      if (inserted) {
        pendingInsertActions = null
        update({
          phase: 'idle',
          finalText: '',
          interimText: '',
          audioLevel: 0,
          startedAt: null,
          panelOpen: false,
          error: null,
          notice: null,
          copied: false,
          copyError: false,
          confirmDiscard: false,
        })
      } else {
        pendingInsertActions = actions
        update({
          phase: 'review',
          finalText: text,
          interimText: '',
          audioLevel: 0,
          startedAt: null,
          panelOpen: true,
          error: 'draft-changed',
          notice: null,
          copied: false,
          copyError: false,
          confirmDiscard: false,
        })
      }
    }

    function scheduleQuietFinish(session, delay) {
      clearTimeout(session.quietTimer)
      session.quietTimer = setTimeout(() => {
        if (current === session && session.stopRequested && !session.finished && !session.failed) finishSession(session)
      }, delay)
    }

    function stopCurrent() {
      const session = current
      if (!session) return
      if (!session.ready) {
        cancelCurrent()
        return
      }
      if (session.stopRequested) return
      session.stopRequested = true
      clearTimeout(session.openTimer)
      session.openTimer = null
      update({ phase: 'stopping' })
      let tail = null
      try {
        if (session.capture) {
          tail = session.capture.flushRemainder()
          session.capture.stop()
          session.capture = null
        }
        if (!sendAudio(session, tail && tail.length ? pcm16Base64(tail) : '', true)) {
          finishSession(session)
          return
        }
      } catch {
        finishSession(session)
        return
      }
      session.finishFallback = setTimeout(() => {
        if (current === session) finishSession(session)
      }, 6000)
      scheduleQuietFinish(session, 1200)
    }

    function cancelCurrent() {
      const session = current
      if (!session) return
      session.cancelled = true
      session.finished = true
      disposeSession(session)
      update({
        phase: 'idle',
        finalText: '',
        interimText: '',
        audioLevel: 0,
        startedAt: null,
        panelOpen: false,
        error: null,
        notice: null,
        copied: false,
        copyError: false,
        confirmDiscard: false,
        showKeyForm: false,
        keySaveState: 'idle',
        keyError: null,
      })
    }

    function handleFrame(session, samples) {
      if (session.finished || session.failed) return
      const encoded = pcm16Base64(samples)
      if (session.ready) {
        if (!sendAudio(session, encoded, false)) abortSession(session, 'connection-lost')
        return
      }
      session.queue.push(encoded)
      if (session.queue.length > 400) abortSession(session, 'connection-timeout')
    }

    function handleLevel(session, level) {
      if (session.finished || session.failed) return
      const now = Date.now()
      if (now - session.lastLevelAt < 80) return
      session.lastLevelAt = now
      update({ audioLevel: Math.min(1, Math.max(0, level * 6)) })
    }

    const SERVER_ERROR_CODES = {
      auth_error: 'invalid-key',
      quota_exceeded: 'usage-limit',
      rate_limited: 'rate-limit',
      commit_throttled: 'rate-limit',
      unaccepted_terms: 'terms',
      transcriber_error: 'service-unavailable',
      queue_overflow: 'service-busy',
      resource_exhausted: 'service-busy',
      session_time_limit_exceeded: 'time-limit',
      input_error: 'audio-error',
      invalid_request: 'service-error',
      chunk_size_exceeded: 'audio-error',
      insufficient_audio_activity: 'no-speech',
      error: 'service-error',
    }

    function onServerMessage(session, event) {
      if (session.finished || session.failed || typeof event.data !== 'string') return
      let message
      try { message = JSON.parse(event.data) } catch { return }
      if (!message || typeof message !== 'object') return
      const type = message.message_type

      if (type === 'session_started') {
        clearTimeout(session.openTimer)
        session.openTimer = null
        session.ready = true
        if (current === session) update({ phase: session.stopRequested ? 'stopping' : 'listening' })
        for (const queued of session.queue) {
          if (!sendAudio(session, queued, false)) {
            abortSession(session, 'connection-lost')
            return
          }
        }
        session.queue.length = 0
        if (session.stopRequested) scheduleQuietFinish(session, 1200)
        return
      }

      if (type === 'partial_transcript') {
        if (typeof message.text === 'string' && !session.stopRequested) update({ interimText: message.text })
        return
      }

      if (type === 'committed_transcript' || type === 'committed_transcript_with_timestamps'
          || type === 'redacted_transcript' || type === 'edited_transcript') {
        const raw = type === 'redacted_transcript' ? message.redacted_text
          : type === 'edited_transcript' ? message.edited_text
            : message.text
        const segment = typeof raw === 'string' ? raw.trim() : ''
        if (segment) {
          const combined = state.finalText ? state.finalText + ' ' + segment : segment
          update({ finalText: combined, interimText: '' })
        } else {
          update({ interimText: '' })
        }
        if (session.stopRequested) scheduleQuietFinish(session, 350)
        return
      }

      if (type === 'warning' || type === 'keyterms_updated' || type === 'speakers_merged' || type === 'speaker_names' || type === 'diarized_transcript') return
      if (typeof type === 'string' && Object.prototype.hasOwnProperty.call(SERVER_ERROR_CODES, type)) {
        const code = SERVER_ERROR_CODES[type]
        if (code === 'no-speech') {
          finishSession(session)
          return
        }
        if (code === 'usage-limit' && session.stopRequested) {
          // The final segment was already requested. If the upstream reports
          // a quota warning during teardown, keep the text that was recognized.
          finishSession(session)
          return
        }
        abortSession(session, code)
      }
    }

    async function startSession(actions) {
      if (isBusy(state.phase) || state.phase === 'review') return
      if (current) disposeSession(current)
      const id = ++sessionSequence
      const session = {
        id,
        actions,
        insertion: actions.captureInsertion(),
        language: state.language,
        cfg: null,
        ws: null,
        capture: null,
        stream: null,
        queue: [],
        ready: false,
        stopRequested: false,
        finished: false,
        failed: false,
        cancelled: false,
        openTimer: null,
        finishFallback: null,
        quietTimer: null,
        lastLevelAt: 0,
      }
      current = session
      pendingInsertActions = null
      update({
        phase: 'requesting',
        panelOpen: true,
        finalText: '',
        interimText: '',
        error: null,
        notice: null,
        audioLevel: 0,
        startedAt: Date.now(),
        showKeyForm: false,
        keyError: null,
        keySaveState: 'idle',
        copied: false,
        copyError: false,
        confirmDiscard: false,
      })

      let data
      try {
        const [configData, tokenData] = await Promise.all([
          api('/config'),
          api('/token', { method: 'POST' }),
        ])
        data = { config: configData.config, token: tokenData.token }
      } catch (error) {
        if (current === session && !session.cancelled) abortSession(session, codeOf(error, 'host-unavailable'))
        return
      }
      if (current !== session || session.cancelled) return

      const mediaDevices = navigator.mediaDevices
      if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
        abortSession(session, 'mic-unavailable')
        return
      }
      if (typeof window.WebSocket === 'undefined') {
        abortSession(session, 'websocket-unavailable')
        return
      }

      let stream
      try {
        stream = await mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
          video: false,
        })
      } catch (error) {
        let code = 'mic-failed'
        if (error && error.name === 'NotAllowedError') code = 'mic-permission'
        else if (error && (error.name === 'NotFoundError' || error.name === 'OverconstrainedError')) code = 'mic-missing'
        else if (error && error.name === 'NotReadableError') code = 'mic-busy'
        if (current === session && !session.cancelled) abortSession(session, code)
        return
      }
      if (current !== session || session.cancelled) {
        try { stream.getTracks().forEach((track) => track.stop()) } catch { /* already stopped */ }
        return
      }

      session.stream = stream
      try {
        session.ws = new window.WebSocket(realtimeUrl(data.config, data.token, session.language))
        session.ws.onopen = () => {
          if (current !== session || session.ready) return
          update({ phase: 'connecting' })
        }
        session.ws.onmessage = (event) => { if (current === session) onServerMessage(session, event) }
        session.ws.onerror = () => {}
        session.ws.onclose = () => {
          if (current !== session || session.finished || session.failed) return
          if (session.stopRequested) finishSession(session)
          else abortSession(session, session.ready ? 'connection-lost' : 'connection-failed')
        }
        session.openTimer = setTimeout(() => {
          if (current === session && !session.ready && !session.finished && !session.failed) abortSession(session, 'connection-timeout')
        }, 12000)
        session.capture = createCapture(
          stream,
          data.config,
          (frame) => handleFrame(session, frame),
          (level) => handleLevel(session, level),
        )
        update({ phase: 'connecting' })
      } catch (error) {
        abortSession(session, codeOf(error, 'audio-context-failed'))
      }
    }

    async function retryInsert() {
      const text = combineTranscript(state.finalText, state.interimText)
      if (!text || !pendingInsertActions || isBusy(state.phase)) return
      let span
      let inserted = false
      try {
        span = pendingInsertActions.captureInsertion()
        inserted = Boolean(pendingInsertActions.insertText(activeInsertionText(span, text), span))
      } catch { inserted = false }
      if (!inserted) {
        update({ error: 'insert-failed', notice: null, confirmDiscard: false })
        return
      }
      pendingInsertActions = null
      update({
        phase: 'idle', finalText: '', interimText: '', error: null, notice: null, panelOpen: false,
        copied: false, copyError: false, confirmDiscard: false, audioLevel: 0, startedAt: null,
      })
    }

    async function copyPendingText() {
      const text = combineTranscript(state.finalText, state.interimText)
      if (!text) return
      try {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw new Error('clipboard unavailable')
        await navigator.clipboard.writeText(text)
        update({ copied: true, copyError: false, confirmDiscard: false })
      } catch {
        update({ copied: false, copyError: true, confirmDiscard: false })
      }
    }

    function discardPending() {
      if (!state.confirmDiscard) {
        update({ confirmDiscard: true, copied: false, copyError: false })
        return
      }
      pendingInsertActions = null
      update({
        phase: 'idle', finalText: '', interimText: '', error: null, notice: null, panelOpen: false,
        copied: false, copyError: false, audioLevel: 0, startedAt: null, showKeyForm: false,
        keyError: null, keySaveState: 'idle', confirmDiscard: false,
      })
    }

    function closePanel() {
      if (isBusy(state.phase) || state.phase === 'review') return
      update({
        panelOpen: false, error: null, notice: null, copied: false, copyError: false,
        confirmDiscard: false, showKeyForm: false, keyError: null, keySaveState: 'idle', statusError: null,
      })
    }

    function toggleOptionsPanel() {
      if (isBusy(state.phase) || state.phase === 'review') return
      if (state.panelOpen) closePanel()
      else update({
        panelOpen: true, error: null, notice: null, copied: false, copyError: false,
        confirmDiscard: false, showKeyForm: false, keyError: null, keySaveState: 'idle',
      })
    }

    /* ------------------------------------------------------------------ *
     * React components                                                   *
     * ------------------------------------------------------------------ */

    function MicIcon({ active }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: 16, height: 16, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
      }, active
        ? h('rect', { x: 6.5, y: 6.5, width: 11, height: 11, rx: 2.5, fill: 'currentColor', stroke: 'none' })
        : [
            h('rect', { key: 'mic', x: 9, y: 3, width: 6, height: 11, rx: 3 }),
            h('path', { key: 'arc', d: 'M5 11a7 7 0 0 0 14 0' }),
            h('path', { key: 'stem', d: 'M12 18v3' }),
            h('path', { key: 'base', d: 'M8.5 21h7' }),
          ])
    }

    function OptionsIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
      }, [
        h('path', { key: 'a', d: 'M2.5 4.5h5M10.5 4.5h3M2.5 11.5h2.5M8 11.5h5.5' }),
        h('circle', { key: 'b', cx: 9, cy: 4.5, r: 1.5 }),
        h('circle', { key: 'c', cx: 6.5, cy: 11.5, r: 1.5 }),
      ])
    }

    function CloseIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
      }, [h('path', { key: 'a', d: 'M4 4l8 8' }), h('path', { key: 'b', d: 'M12 4l-8 8' })])
    }

    function Waveform({ phase, level }) {
      const bars = [0.45, 0.75, 1, 0.7, 0.5]
      const active = phase === 'listening'
      const animated = phase === 'connecting' || phase === 'stopping'
      return h('span', {
        className: 'vd-bars', 'data-animate': animated ? 'true' : 'false', 'aria-hidden': true,
      }, bars.map((factor, index) => h('i', {
        key: index,
        style: { height: active ? Math.max(3, Math.round(3 + level * 18 * factor)) + 'px' : '11px' },
      })))
    }

    function Banner({ tone, children }) {
      return h('div', {
        className: 'vd-banner', 'data-tone': tone, role: tone === 'error' ? 'alert' : 'status',
      }, children)
    }

    function TranscriptView({ state: snapshot, placeholder, live }) {
      const ref = useRef(null)
      const combined = snapshot.finalText + snapshot.interimText
      useEffect(() => {
        const element = ref.current
        if (element) element.scrollTop = element.scrollHeight
      }, [combined])
      const hasText = combined.trim().length > 0
      return h('div', {
        className: 'vd-transcript', ref,
      }, hasText
        ? [
            snapshot.finalText ? h('span', { key: 'final', className: 'vd-final' }, snapshot.finalText) : null,
            snapshot.finalText && snapshot.interimText && !/^\s/.test(snapshot.interimText) ? ' ' : null,
            snapshot.interimText ? h('span', { key: 'interim', className: 'vd-interim' }, snapshot.interimText) : null,
            live && (snapshot.phase === 'listening' || snapshot.phase === 'stopping')
              ? h('span', { key: 'caret', className: 'vd-caret', 'aria-hidden': true })
              : null,
          ]
        : h('span', { className: 'vd-placeholder' }, placeholder))
    }

    function KeySection({ t, inputActions }) {
      const snapshot = useVoiceState()
      const [keyInput, setKeyInput] = useState('')
      const inputRef = useRef(null)

      useEffect(() => {
        if (snapshot.keySaveState === 'saved') setKeyInput('')
      }, [snapshot.keySaveState])

      useEffect(() => {
        if (!snapshot.status || !snapshot.status.configured || snapshot.showKeyForm) {
          const element = inputRef.current
          if (element) element.focus()
        }
      }, [snapshot.status, snapshot.showKeyForm])

      if (snapshot.statusLoading && !snapshot.status) {
        return h('div', { className: 'vd-key' }, h('span', { className: 'vd-key-status-line' }, t('statusLoading')))
      }

      if (snapshot.statusError && !snapshot.status) {
        const alreadyShown = snapshot.error === snapshot.statusError
        return h('div', { className: 'vd-key' },
          !alreadyShown && h('span', { className: 'vd-error-text', role: 'alert' }, t('error:' + snapshot.statusError)),
          h('div', { className: 'vd-actions' },
            h('button', {
              type: 'button', className: 'vd-button', onClick: () => { refreshStatus() },
            }, t('retry'))))
      }

      const status = snapshot.status
      if (!status) {
        return h('div', { className: 'vd-key' },
          h('button', {
            type: 'button', className: 'vd-button', onClick: () => { refreshStatus() },
          }, t('retry')))
      }

      const saving = snapshot.keySaveState === 'saving'
      const configured = Boolean(status.configured)
      const editing = snapshot.showKeyForm || !configured
      const source = status.source
      const sourceKey = source === 'file' ? 'keySourceStored'
        : source === 'env' || source === 'environment' ? 'keySourceEnv'
          : 'keySourceOther'
      const canRemove = configured && source === 'file' && status.writable !== false

      if (configured && !editing) {
        return h('div', { className: 'vd-key' },
          h('div', { className: 'vd-key-row' },
            h('span', { className: 'vd-key-state' },
              h('span', { className: 'vd-key-dot', 'data-configured': 'true', 'aria-hidden': true }),
              h('span', null, t('keyConfigured'))),
            h('button', {
              type: 'button', className: 'vd-button', 'data-variant': 'primary', disabled: saving,
              onClick: () => { startSession(inputActions) },
            }, t('startNow')),
            status.writable !== false && h('button', {
              type: 'button', className: 'vd-button', disabled: saving,
              onClick: () => { update({ showKeyForm: true, keyError: null, keySaveState: 'idle' }) },
            }, t('keyChange')),
            canRemove && h('button', {
              type: 'button', className: 'vd-button', disabled: saving,
              onClick: () => { removeApiKey() },
            }, saving ? t('keySaving') : t('keyRemove'))),
          h('span', { className: 'vd-key-status-line' }, t(sourceKey)),
          snapshot.keySaveState === 'saved' && h('span', { className: 'vd-saved', role: 'status' }, t('keySaved')))
      }

      const submit = (event) => {
        event.preventDefault()
        saveApiKey(keyInput)
      }

      return h('div', { className: 'vd-key' },
        h('span', { className: 'vd-label' }, configured ? t('keyChangeTitle') : t('keyTitle')),
        h('p', { className: 'vd-key-help' }, t('keyHelp')),
        h('form', { className: 'vd-key-form', onSubmit: submit },
          h('input', {
            id: 'vd-key-input', ref: inputRef, className: 'vd-input', type: 'password',
            value: keyInput, disabled: saving, autoComplete: 'off', spellCheck: false,
            placeholder: t('keyPlaceholder'), 'aria-label': t('keyInputLabel'),
            onChange: (event) => {
              setKeyInput(event.target.value)
              if (snapshot.keyError) update({ keyError: null })
            },
          }),
          h('button', {
            type: 'submit', className: 'vd-button', 'data-variant': 'primary',
            disabled: saving || keyInput.trim() === '',
          }, saving ? t('keySaving') : t('keySave')),
          configured && h('button', {
            type: 'button', className: 'vd-button', disabled: saving,
            onClick: () => {
              setKeyInput('')
              update({ showKeyForm: false, keyError: null, keySaveState: 'idle' })
            },
          }, t('keyCancel'))),
        snapshot.keyError && h('div', { className: 'vd-error-text', role: 'alert' }, t('error:' + snapshot.keyError)),
        h('a', {
          className: 'vd-link', href: 'https://elevenlabs.io/app/settings/api-keys',
          target: '_blank', rel: 'noopener noreferrer',
        }, t('keyGet')))
    }

    function statusText(phase, t) {
      if (phase === 'requesting') return t('requesting')
      if (phase === 'connecting') return t('connecting')
      if (phase === 'stopping') return t('stopping')
      return t('listening')
    }

    function elapsedLabel(startedAt) {
      if (typeof startedAt !== 'number') return ''
      const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      if (seconds < 60) return seconds + 's'
      const minutes = Math.floor(seconds / 60)
      const rest = seconds % 60
      if (minutes < 60) return minutes + ':' + String(rest).padStart(2, '0')
      const hours = Math.floor(minutes / 60)
      return hours + ':' + String(minutes % 60).padStart(2, '0') + ':' + String(rest).padStart(2, '0')
    }

    function DictationPanel({ t, inputActions }) {
      const snapshot = useVoiceState()
      const [, tick] = useState(0)
      const panelRef = useRef(null)
      const insertRef = useRef(null)
      const restoreFocusRef = useRef(null)
      const wasVisibleRef = useRef(false)
      const busy = isBusy(snapshot.phase)
      const review = snapshot.phase === 'review'
      const visible = snapshot.panelOpen || busy || review
      const reviewText = combineTranscript(snapshot.finalText, snapshot.interimText)
      const showReviewText = reviewText.length > 0

      useEffect(() => {
        if (!busy) return undefined
        const timer = setInterval(() => tick((value) => value + 1), 250)
        return () => clearInterval(timer)
      }, [busy])

      useEffect(() => {
        if (snapshot.panelOpen && snapshot.phase === 'idle' && !snapshot.error) refreshStatus()
      }, [snapshot.panelOpen])

      useEffect(() => {
        if (visible && !wasVisibleRef.current && typeof document !== 'undefined') {
          restoreFocusRef.current = document.activeElement
        }
        if (!visible && wasVisibleRef.current && typeof document !== 'undefined') {
          const target = restoreFocusRef.current
          restoreFocusRef.current = null
          if (target && typeof target.focus === 'function' && document.contains(target)) target.focus()
        }
        wasVisibleRef.current = visible
      }, [visible])

      useEffect(() => {
        if (!visible || busy || review || typeof document === 'undefined') return
        const panel = panelRef.current
        if (panel && !panel.contains(document.activeElement)) panel.focus()
      }, [visible, busy, review])

      useEffect(() => {
        if (review && insertRef.current) insertRef.current.focus()
      }, [review])

      if (!visible) return null

      const onPanelKeyDown = (event) => {
        if (event.key !== 'Escape' || busy) return
        event.stopPropagation()
        if (review) discardPending()
        else closePanel()
      }

      if (busy) {
        const stopLabel = snapshot.phase === 'stopping' ? t('finishingButton')
          : snapshot.phase === 'listening' ? t('stopButton') : t('cancel')
        return h('section', {
          className: 'vd-panel vd-live-panel', role: 'region', 'aria-label': t('title'),
          ref: panelRef, onKeyDown: onPanelKeyDown,
        },
          snapshot.phase !== 'listening' && h('div', { className: 'vd-progress', 'aria-hidden': true }),
          h('div', { className: 'vd-live' },
            h('div', { className: 'vd-live-head' },
              h('span', { className: 'vd-dot', 'data-phase': snapshot.phase, 'aria-hidden': true }),
              h('span', { className: 'vd-status', 'aria-hidden': true }, statusText(snapshot.phase, t)),
              h('span', { className: 'vd-sr-only', role: 'status', 'aria-live': 'polite' }, statusText(snapshot.phase, t)),
              h(Waveform, { phase: snapshot.phase, level: snapshot.audioLevel }),
              h('span', { className: 'vd-time', 'aria-hidden': true }, elapsedLabel(snapshot.startedAt)),
              h('button', {
                type: 'button', className: 'vd-button', disabled: snapshot.phase === 'stopping',
                onClick: () => { stopCurrent() },
              }, stopLabel)),
            h(TranscriptView, {
              state: snapshot, live: true, placeholder: hintForPhase(snapshot.phase, t),
            })))
      }

      return h('section', {
        className: 'vd-panel vd-settings', role: 'region', 'aria-label': t('title'),
        ref: panelRef, tabIndex: -1, onKeyDown: onPanelKeyDown,
      },
        h('div', { className: 'vd-head' },
          h('span', { className: 'vd-title' }, showReviewText ? t('reviewTitle') : t('title')),
          !review && h('button', {
            type: 'button', className: 'vd-close', 'aria-label': t('close'), title: t('close'),
            onClick: () => { closePanel() },
          }, h(CloseIcon))),
        displayError(snapshot.error, t) && h(Banner, { tone: 'error' }, t('error:' + snapshot.error)),
        snapshot.notice && h(Banner, { tone: 'neutral' }, t('notice:' + snapshot.notice)),
        snapshot.copied && h(Banner, { tone: 'success' }, t('copied')),
        snapshot.copyError && h(Banner, { tone: 'error' }, t('copy-failed')),
        showReviewText && h(React.Fragment, null,
          h(TranscriptView, { state: snapshot, placeholder: '', live: false }),
          snapshot.interimText.trim() && h('p', { className: 'vd-key-help' }, t('unconfirmedNote')),
          h('div', { className: 'vd-actions' },
            h('button', {
              type: 'button', className: 'vd-button', 'data-variant': 'primary', ref: insertRef,
              onClick: () => { retryInsert() },
            }, t('insertDraft')),
            h('button', {
              type: 'button', className: 'vd-button',
              onClick: () => { copyPendingText() },
            }, t('copy')),
            h('button', {
              type: 'button', className: 'vd-button',
              'data-danger': snapshot.confirmDiscard ? 'true' : 'false',
              onClick: () => { discardPending() },
            }, snapshot.confirmDiscard ? t('discardConfirm') : t('discard')))),
        h('div', { className: 'vd-fields' },
          h('div', { className: 'vd-field' },
            h('label', { className: 'vd-label', htmlFor: 'vd-language' }, t('language')),
            h('select', {
              id: 'vd-language', className: 'vd-select', value: snapshot.language,
              onChange: (event) => { setLanguage(event.target.value) },
            }, LANGUAGES.map((language) => h('option', {
              key: language.code, value: language.code,
            }, language.code === 'auto' ? t('languageAuto') : language.label)))),
          h(KeySection, { t, inputActions })))
    }

    function displayError(code, t) {
      return Boolean(code) && t('error:' + code) !== 'error:' + code
    }

    function MicControls({ inputActions, t }) {
      const snapshot = useVoiceState()
      const busy = isBusy(snapshot.phase)
      const review = snapshot.phase === 'review'

      useEffect(() => { refreshStatus() }, [])
      useEffect(() => () => { cancelCurrent() }, [])

      const onClick = async () => {
        if (snapshot.phase === 'stopping' || review) return
        if (busy) {
          stopCurrent()
          return
        }
        let status = snapshot.status
        if (!status) status = await refreshStatus()
        if (!status) {
          update({
            phase: 'idle', panelOpen: true, error: snapshot.statusError || 'host-unavailable',
            notice: null, showKeyForm: false, copied: false, copyError: false, confirmDiscard: false,
          })
          return
        }
        if (!status.configured) {
          update({
            phase: 'idle', panelOpen: true, error: null, notice: null,
            showKeyForm: true, keyError: null, keySaveState: 'idle',
            copied: false, copyError: false, confirmDiscard: false,
          })
          return
        }
        startSession(inputActions)
      }

      const label = busy
        ? (snapshot.phase === 'stopping' ? t('finishingButton')
          : snapshot.phase === 'listening' ? t('stop') : t('cancel'))
        : t('start')

      return h('div', { className: 'vd-controls' },
        h('button', {
          type: 'button', className: 'vd-btn',
          'data-active': busy ? 'true' : 'false',
          'data-phase': snapshot.phase,
          'aria-label': label, 'aria-pressed': busy ? 'true' : 'false',
          title: label, disabled: review || snapshot.phase === 'stopping',
          onClick: () => { onClick() },
        }, h(MicIcon, { active: busy })),
        h('button', {
          type: 'button', className: 'vd-more',
          'data-open': snapshot.panelOpen ? 'true' : 'false',
          'aria-label': t('options'), 'aria-expanded': snapshot.panelOpen ? 'true' : 'false',
          title: t('options'), disabled: busy || review,
          onClick: () => { toggleOptionsPanel() },
        }, h(OptionsIcon)))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        runtime.disposed = false

        ctx.effect(() => {
          if (typeof document === 'undefined') return undefined
          const existing = document.getElementById(STYLE_ID)
          if (existing) existing.remove()
          const style = document.createElement('style')
          style.id = STYLE_ID
          style.setAttribute('data-plugin', '@local/voice-dictation')
          style.textContent = CSS
          document.head.appendChild(style)
          return () => {
            if (style.parentNode) style.parentNode.removeChild(style)
          }
        }, 'voice-dictation: styles')

        ctx.effect(() => ctx.locale.register('voice-dictation', {
          en: {
            title: 'Voice dictation',
            start: 'Dictate by voice',
            stop: 'Stop dictation and insert',
            stopButton: 'Stop and insert',
            finishingButton: 'Finishing…',
            cancel: 'Cancel dictation',
            options: 'Dictation options',
            close: 'Close dictation options',
            retry: 'Try again',
            language: 'Dictation language',
            languageAuto: 'Detect automatically',
            requesting: 'Preparing the microphone…',
            connecting: 'Connecting to speech recognition…',
            listening: 'Listening — speak now',
            stopping: 'Finishing the transcription…',
            connectingHint: 'Your words will appear here in real time.',
            listeningHint: 'Speak naturally. Your words appear here in real time.',
            stoppingHint: 'Finishing the part you just spoke…',
            reviewTitle: 'Recognized dictation',
            insertDraft: 'Insert into draft',
            copy: 'Copy',
            discard: 'Discard',
            discardConfirm: 'Confirm discard',
            startNow: 'Dictate now',
            unconfirmedNote: 'Words in italics are provisional and may contain mistakes.',
            copied: 'Text copied to the clipboard.',
            'copy-failed': 'Could not copy. Select the text and copy it manually.',
            statusLoading: 'Checking voice dictation setup…',
            keyTitle: 'Connect ElevenLabs',
            keyChangeTitle: 'Replace ElevenLabs API key',
            keyHelp: 'Audio is streamed live to ElevenLabs Scribe with your own API key. The key is kept by DeepSeek Harness on this computer and is never shown again after saving.',
            keyConfigured: 'ElevenLabs key configured',
            keySourceStored: 'Stored securely on this computer by the Harness credentials service.',
            keySourceEnv: 'Provided by the ELEVENLABS_API_KEY environment variable.',
            keySourceOther: 'Provided by this environment.',
            keyInputLabel: 'ElevenLabs API key',
            keyPlaceholder: 'Paste your sk_… API key',
            keySave: 'Validate and save',
            keySaving: 'Working…',
            keySaved: 'Key validated and saved.',
            keyChange: 'Change',
            keyRemove: 'Remove',
            keyCancel: 'Cancel',
            keyGet: 'Get an API key on the ElevenLabs website',
            'notice:no-speech': 'No speech was recognized.',
            'error:host-unavailable': 'The voice dictation server is unavailable. Re-enable the plugin in Plugins and reload the page.',
            'error:host-error': 'The voice dictation server returned an unexpected response.',
            'error:missing-key': 'Add your ElevenLabs API key to start dictating.',
            'error:invalid-key-format': 'Enter a valid API key.',
            'error:credentials-unavailable': 'The API key could not be stored securely in this profile.',
            'error:invalid-key': 'ElevenLabs rejected the API key. Check the key and try again.',
            'error:quota-exceeded': 'ElevenLabs refused the token request for lack of balance or credits (HTTP 402).',
            'error:usage-limit': 'ElevenLabs interrupted this session for a usage or quota limit (quota_exceeded). This can be temporary or mean insufficient speech recognition credits. The text already recognized was kept.',
            'error:rate-limit': 'Too many requests in a short time. Wait a few seconds and try again.',
            'error:service-unavailable': 'Speech recognition is unavailable right now. Try again shortly.',
            'error:service-busy': 'Speech recognition is busy. Try again shortly.',
            'error:timeout': 'Speech recognition took too long to respond. Try again.',
            'error:network-error': 'Could not reach ElevenLabs. Check your internet connection.',
            'error:token-failed': 'Could not start the speech recognition session. Try again.',
            'error:invalid-token-response': 'The speech recognition service returned an invalid response.',
            'error:mic-unavailable': 'This environment does not provide microphone access.',
            'error:mic-permission': 'Microphone permission was denied. Allow microphone access and try again.',
            'error:mic-missing': 'No microphone was found.',
            'error:mic-busy': 'The microphone is in use by another app or could not start.',
            'error:mic-failed': 'Could not access the microphone.',
            'error:audio-context-failed': 'Could not process audio from the microphone.',
            'error:websocket-unavailable': 'This environment cannot open a real-time connection.',
            'error:connection-timeout': 'Connecting to speech recognition took too long.',
            'error:connection-failed': 'Could not connect to speech recognition. Check your internet connection.',
            'error:connection-lost': 'The speech recognition connection was interrupted.',
            'error:terms': 'Accept the ElevenLabs service terms on their website to use speech recognition.',
            'error:audio-error': 'The service rejected an audio chunk. Try again.',
            'error:time-limit': 'The recognition session time limit was reached. The recognized text was kept.',
            'error:service-error': 'Speech recognition reported an error. Try again.',
            'error:key-save-failed': 'Could not save the API key. Try again.',
            'error:key-remove-failed': 'Could not remove the API key. Try again.',
            'error:draft-changed': 'The draft changed while you were dictating. Review the text and insert it at the current cursor.',
            'error:insert-failed': 'Could not insert the text into the draft.',
          },
          pt: {
            title: 'Ditado por voz',
            start: 'Ditar por voz',
            stop: 'Parar o ditado e inserir',
            stopButton: 'Parar e inserir',
            finishingButton: 'Finalizando…',
            cancel: 'Cancelar o ditado',
            options: 'Opções de ditado',
            close: 'Fechar opções de ditado',
            retry: 'Tentar novamente',
            language: 'Idioma do ditado',
            languageAuto: 'Detectar automaticamente',
            requesting: 'Preparando o microfone…',
            connecting: 'Conectando ao reconhecimento de voz…',
            listening: 'Ouvindo — fale agora',
            stopping: 'Finalizando a transcrição…',
            connectingHint: 'Seu texto aparecerá aqui em tempo real.',
            listeningHint: 'Fale normalmente. Seu texto aparece aqui em tempo real.',
            stoppingHint: 'Finalizando o trecho que você acabou de falar…',
            reviewTitle: 'Ditado reconhecido',
            insertDraft: 'Inserir no rascunho',
            copy: 'Copiar',
            discard: 'Descartar',
            discardConfirm: 'Confirmar descarte',
            startNow: 'Ditar agora',
            unconfirmedNote: 'As palavras em itálico são provisórias e podem conter erros.',
            copied: 'Texto copiado para a área de transferência.',
            'copy-failed': 'Não foi possível copiar. Selecione o texto e copie manualmente.',
            statusLoading: 'Verificando a configuração do ditado…',
            keyTitle: 'Conectar ao ElevenLabs',
            keyChangeTitle: 'Alterar a chave da API ElevenLabs',
            keyHelp: 'O áudio é enviado em tempo real ao ElevenLabs Scribe usando a sua própria chave de API. O DeepSeek Harness guarda a chave neste computador e não a exibe novamente depois de salvar.',
            keyConfigured: 'Chave da ElevenLabs configurada',
            keySourceStored: 'Guardada com segurança neste computador pelo serviço de credenciais do Harness.',
            keySourceEnv: 'Fornecida pela variável de ambiente ELEVENLABS_API_KEY.',
            keySourceOther: 'Fornecida por este ambiente.',
            keyInputLabel: 'Chave da API ElevenLabs',
            keyPlaceholder: 'Cole sua chave sk_…',
            keySave: 'Validar e salvar',
            keySaving: 'Salvando…',
            keySaved: 'Chave validada e guardada.',
            keyChange: 'Alterar',
            keyRemove: 'Remover',
            keyCancel: 'Cancelar',
            keyGet: 'Obter uma chave no site da ElevenLabs',
            'notice:no-speech': 'Nenhuma fala foi reconhecida.',
            'error:host-unavailable': 'O servidor do ditado por voz não está disponível. Reative o plugin em Plugins e recarregue a página.',
            'error:host-error': 'O servidor do ditado por voz respondeu de forma inesperada.',
            'error:missing-key': 'Configure sua chave da ElevenLabs para começar a ditar.',
            'error:invalid-key-format': 'Digite uma chave de API válida.',
            'error:credentials-unavailable': 'Não foi possível guardar a chave com segurança neste perfil.',
            'error:invalid-key': 'A ElevenLabs recusou a chave da API. Confira a chave e tente novamente.',
            'error:quota-exceeded': 'A ElevenLabs recusou a solicitação de token por falta de saldo ou créditos (HTTP 402).',
            'error:usage-limit': 'A ElevenLabs interrompeu esta sessão por limite de uso ou cota (quota_exceeded). Pode ser temporário ou indicar créditos insuficientes para reconhecimento de fala. O texto já reconhecido foi preservado.',
            'error:rate-limit': 'Muitas solicitações em pouco tempo. Aguarde alguns segundos e tente novamente.',
            'error:service-unavailable': 'O reconhecimento de voz está indisponível no momento. Tente novamente em instantes.',
            'error:service-busy': 'O reconhecimento de voz está ocupado. Tente novamente em instantes.',
            'error:timeout': 'O reconhecimento de voz demorou demais para responder. Tente novamente.',
            'error:network-error': 'Não foi possível conectar à ElevenLabs. Verifique sua conexão com a internet.',
            'error:token-failed': 'Não foi possível iniciar a sessão de reconhecimento de voz. Tente novamente.',
            'error:invalid-token-response': 'O serviço de reconhecimento de voz retornou uma resposta inválida.',
            'error:mic-unavailable': 'Este ambiente não oferece acesso ao microfone.',
            'error:mic-permission': 'A permissão de microfone foi negada. Permita o acesso ao microfone e tente novamente.',
            'error:mic-missing': 'Nenhum microfone foi encontrado.',
            'error:mic-busy': 'O microfone está em uso por outro aplicativo ou não pôde ser iniciado.',
            'error:mic-failed': 'Não foi possível acessar o microfone.',
            'error:audio-context-failed': 'Não foi possível processar o áudio do microfone.',
            'error:websocket-unavailable': 'Este ambiente não consegue abrir uma conexão em tempo real.',
            'error:connection-timeout': 'A conexão com o reconhecimento de voz demorou demais.',
            'error:connection-failed': 'Não foi possível conectar ao reconhecimento de voz. Verifique sua conexão com a internet.',
            'error:connection-lost': 'A conexão com o reconhecimento de voz foi interrompida.',
            'error:terms': 'Aceite os termos de serviço da ElevenLabs no site deles para usar o reconhecimento de voz.',
            'error:audio-error': 'O serviço recusou um trecho do áudio. Tente novamente.',
            'error:time-limit': 'O limite de duração da sessão de reconhecimento foi atingido. O texto reconhecido foi preservado.',
            'error:service-error': 'O reconhecimento de voz encontrou um erro. Tente novamente.',
            'error:key-save-failed': 'Não foi possível salvar a chave da API. Tente novamente.',
            'error:key-remove-failed': 'Não foi possível remover a chave da API. Tente novamente.',
            'error:draft-changed': 'O rascunho mudou durante o ditado. Revise o texto e insira-o no ponto atual do cursor.',
            'error:insert-failed': 'Não foi possível inserir o texto no rascunho.',
          },
        }), 'voice-dictation: dictionaries')

        const t = ctx.locale.bind('voice-dictation')

        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right', id: 'voice-dictation-mic', order: 10,
        }, (props) => h(MicControls, { inputActions: props.inputActions, t })))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'voice-dictation-caption', order: 10,
        }, (props) => h(DictationPanel, { t, inputActions: props.inputActions })))

        ctx.effect(() => {
          if (typeof document === 'undefined') return undefined
          const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden' && current) cancelCurrent()
          }
          const onKeyDown = (event) => {
            if (event.key === 'Escape' && current) {
              event.preventDefault()
              cancelCurrent()
            }
          }
          document.addEventListener('visibilitychange', onVisibilityChange)
          document.addEventListener('keydown', onKeyDown)
          return () => {
            document.removeEventListener('visibilitychange', onVisibilityChange)
            document.removeEventListener('keydown', onKeyDown)
          }
        }, 'voice-dictation: page visibility')

        ctx.effect(() => () => {
          runtime.disposed = true
          cancelCurrent()
          listeners.clear()
        }, 'voice-dictation: cleanup')
      },
    }
  },
})
