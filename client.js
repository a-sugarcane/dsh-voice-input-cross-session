window.__ModuleLoader__.load({
  id: '@local/voice-focus-guard',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** @type {any} */
    let RemoteStreamCarrierError;
    try {
      const gateway = require('@deepseek-ai/dsh-api-gateway/client');
      RemoteStreamCarrierError = gateway.RemoteStreamCarrierError;
    } catch {
      RemoteStreamCarrierError = Error;
    }
    let microphoneStore = null;
    try {
      const store = require('@deepseek-ai/dsh-client-store');
      microphoneStore = store.createSnapshotStore({ id: '', label: '' }, { persist: { name: 'dsh.voice-input.microphone' } });
    } catch {
      microphoneStore = null;
    }

    function selectedMicrophoneId() {
      try {
        const saved = microphoneStore?.getSnapshot();
        return typeof saved?.id === 'string' ? saved.id : '';
      } catch {
        return '';
      }
    }

    const NS = 'voice-focus-guard';
    const BUSY = new Set(['requesting', 'recording', 'transcribing', 'pending']);
    const zh = {
      requesting: '正在请求麦克风…',
      recording: '正在原对话录音…',
      transcribing: '正在识别…',
      transcribingCloud: '云端识别中…',
      stop: '停止并转写',
      cancel: '取消录音',
      dismiss: '关闭',
      start: '开始语音输入',
      openSetup: '语音识别尚未就绪，点击打开语音输入设置',
      setupHint: '语音识别尚未就绪。请进入「设置 → 插件 → 语音输入」，在详情页完成模型准备或登录后再试。',
      busyOther: '另一条对话正在录音或有待插入的识别结果。请回到原对话处理。',
      pendingTitle: '识别结果待插入原对话',
      pendingConflict: '原对话草稿已经变化，请确认是否仍要按当前光标插入。',
      'error.insertBusy': '原对话当前正在提交或不可编辑，请稍后再试。',
      'error.insertFailed': '无法插入原对话草稿，请查看原对话状态后重试。',
      insertAtCaret: '按当前光标插入',
      discard: '丢弃',
      empty: '没有识别到语音',
      tooLarge: '录音超过了识别服务的长度上限',
      'error.permission': '没有获得麦克风权限',
      'error.unavailable': '无法使用麦克风',
      'error.deviceMissing': '找不到可用的麦克风',
      'error.interrupted': '麦克风连接被中断',
      'error.cancelled': '录音已取消',
      'error.empty': '没有录到声音',
      'error.signIn': '需要登录 DeepSeek 或配置 API Key',
      'error.apiKey': 'DeepSeek API Key 无效，请检查模型设置',
      'error.rateLimited': '识别服务当前限流，请稍后再试',
      'error.quota': '识别额度已用尽，请在语音插件设置中改用其他识别服务',
      'error.serviceUnavailable': '识别服务暂时不可用，请稍后再试',
      'error.timeout': '识别超时，请重试',
      'error.invalidAudio': '录音无效，请重新录一次',
      'error.failed': '语音识别失败：{message}',
    };
    const en = {
      requesting: 'Requesting microphone…',
      recording: 'Recording for the original conversation…',
      transcribing: 'Transcribing…',
      transcribingCloud: 'Recognizing in the cloud…',
      stop: 'Stop and transcribe',
      cancel: 'Cancel recording',
      dismiss: 'Close',
      start: 'Start voice input',
      openSetup: 'Voice input is not ready. Open voice input settings.',
      setupHint: 'Voice input is not ready. Open Settings → Plugins → Voice input and finish preparing a provider or signing in.',
      busyOther: 'Another conversation is recording or has a transcript waiting to be inserted. Return to that conversation to handle it.',
      pendingTitle: 'Transcript ready for the original conversation',
      pendingConflict: 'The original draft has changed. Confirm whether to insert at the current cursor.',
      'error.insertBusy': 'The original conversation is submitting or is not editable right now. Try again in a moment.',
      'error.insertFailed': 'Could not insert into the original draft. Check that conversation and try again.',
      insertAtCaret: 'Insert at current cursor',
      discard: 'Discard',
      empty: 'No speech was recognized',
      tooLarge: 'The recording exceeds the service’s length limit',
      'error.permission': 'Microphone permission was not granted',
      'error.unavailable': 'The microphone is unavailable',
      'error.deviceMissing': 'No microphone was found',
      'error.interrupted': 'The microphone was disconnected',
      'error.cancelled': 'Recording was cancelled',
      'error.empty': 'No audio was recorded',
      'error.signIn': 'Sign in to DeepSeek or configure an API key',
      'error.apiKey': 'The DeepSeek API key is invalid. Check the model settings.',
      'error.rateLimited': 'The recognition service is rate-limited. Try again later.',
      'error.quota': 'The recognition allowance is exhausted. Switch to another provider in the voice plugin settings.',
      'error.serviceUnavailable': 'The recognition service is temporarily unavailable. Try again later.',
      'error.timeout': 'Recognition timed out. Try again.',
      'error.invalidAudio': 'The recording is invalid. Record it again.',
      'error.failed': 'Transcription failed: {message}',
    };

    /* Browser capture and native Web Audio resampling, adapted from DeepSeek Harness'
       MIT-licensed @deepseek-ai/dsh-experimental-client-ui-voice-input package. */
    class RecordingError extends Error {
      constructor(kind) {
        super(kind);
        this.name = 'RecordingError';
        this.kind = kind;
      }
    }

    function encodeWave(samples) {
      const bytes = new Uint8Array(44 + samples.length * 2);
      const view = new DataView(bytes.buffer);
      const text = (at, value) => { for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i); };
      text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
      view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data');
      view.setUint32(40, samples.length * 2, true);
      for (const [i, sample] of samples.entries()) {
        const value = Math.max(-1, Math.min(1, sample));
        view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
      }
      return bytes;
    }

    function audioBase64(bytes) {
      let text = '';
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    }

    class Recording {
      constructor(onDispose, deviceId = '') {
        this.onDispose = onDispose;
        this.deviceId = deviceId;
        this.stream = undefined;
        this.recorder = undefined;
        this.context = undefined;
        this.analyser = undefined;
        this.samples = new Float32Array(256);
        this.chunks = [];
        this.lifetime = new AbortController();
        this.disposal = undefined;
      }

      async preview(onError) {
        const devices = navigator.mediaDevices;
        if (!devices) throw new RecordingError('unavailable');
        let stream;
        try {
          stream = await devices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              ...(this.deviceId === '' ? {} : { deviceId: { exact: this.deviceId } }),
            },
            video: false,
          });
        } catch (error) {
          if (error instanceof DOMException) {
            if (error.name === 'NotAllowedError') throw new RecordingError('permission');
            if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') throw new RecordingError('deviceMissing');
          }
          throw error;
        }
        if (this.lifetime.signal.aborted) {
          stream.getTracks().forEach(track => { track.stop(); });
          throw new RecordingError('cancelled');
        }
        this.stream = stream;
        try {
          this.context = new AudioContext();
          this.analyser = this.context.createAnalyser();
          this.analyser.fftSize = this.samples.length;
          this.context.createMediaStreamSource(stream).connect(this.analyser);
          for (const track of stream.getTracks()) {
            track.addEventListener('ended', () => { this.interrupted(onError); }, { signal: this.lifetime.signal });
          }
        } catch (error) {
          await this.dispose();
          throw error;
        }
      }

      async start(onError) {
        if (typeof MediaRecorder === 'undefined') throw new RecordingError('unavailable');
        await this.preview(onError);
        if (this.lifetime.signal.aborted) throw new RecordingError('cancelled');
        try {
          this.recorder = new MediaRecorder(this.stream);
          this.recorder.ondataavailable = event => {
            if (!this.lifetime.signal.aborted && event.data.size > 0) this.chunks.push(event.data);
          };
          this.recorder.onerror = () => { this.interrupted(onError); };
          this.recorder.start();
        } catch (error) {
          await this.dispose();
          throw error;
        }
      }

      interrupted(onError) {
        if (this.lifetime.signal.aborted) return;
        void this.dispose().catch(() => undefined);
        try { onError?.(new RecordingError('interrupted')); } catch (error) {
          console.error('Speech recording error handler failed', error);
        }
      }

      amplitude() {
        if (!this.analyser) return 0;
        this.analyser.getFloatTimeDomainData(this.samples);
        let sum = 0;
        for (const sample of this.samples) sum += sample * sample;
        return Math.sqrt(sum / this.samples.length);
      }

      async stop(maxDurationSeconds) {
        const recorder = this.recorder;
        const context = this.context;
        if (!recorder || !context || recorder.state !== 'recording') {
          await this.dispose();
          throw new RecordingError('empty');
        }
        try {
          await new Promise((resolve, reject) => {
            recorder.onstop = () => { resolve(); };
            recorder.onerror = () => { reject(new RecordingError('empty')); };
            recorder.stop();
          });
          this.stream?.getTracks().forEach(track => { track.stop(); });
          this.lifetime.signal.throwIfAborted();
          const blob = new Blob(this.chunks, { type: recorder.mimeType });
          if (blob.size === 0) throw new RecordingError('empty');
          const decoded = await context.decodeAudioData(await blob.arrayBuffer());
          this.lifetime.signal.throwIfAborted();
          const offline = new OfflineAudioContext(1, Math.max(1, Math.floor(Math.min(decoded.duration, maxDurationSeconds) * 16000)), 16000);
          const source = offline.createBufferSource();
          source.buffer = decoded;
          source.connect(offline.destination);
          source.start();
          const resampled = await offline.startRendering();
          this.lifetime.signal.throwIfAborted();
          return encodeWave(resampled.getChannelData(0));
        } finally {
          await this.dispose();
        }
      }

      dispose() {
        if (!this.disposal) {
          const closing = Promise.withResolvers();
          this.disposal = closing.promise;
          void this.release().then(closing.resolve, closing.reject);
        }
        return this.disposal;
      }

      async release() {
        this.lifetime.abort(new RecordingError('cancelled'));
        if (this.recorder?.state === 'recording') this.recorder.stop();
        this.stream?.getTracks().forEach(track => { track.stop(); });
        this.stream = undefined;
        const context = this.context;
        this.context = undefined;
        this.analyser = undefined;
        this.chunks = [];
        try {
          if (context && context.state !== 'closed') await context.close();
        } finally {
          this.onDispose();
        }
      }
    }

    function selectedProvider(catalog) {
      return catalog?.providers.find(provider => provider.id === catalog.selection.providerId);
    }

    function canRecordWith(catalog) {
      const provider = selectedProvider(catalog);
      const phase = provider?.preparation.phase;
      return phase === 'ready' || phase === 'standby' || phase === 'waking';
    }

    function draftFingerprint(input) {
      return JSON.stringify({
        draft: input.draft,
        attachments: input.attachmentIds,
        occurrences: input.occurrences,
      });
    }

    function captureFailure(failure) {
      if (failure instanceof RecordingError) {
        if (failure.kind === 'empty') return { key: 'empty' };
        return { key: 'error.' + failure.kind };
      }
      return { key: 'error.failed', params: { message: failure instanceof Error ? failure.message : String(failure) } };
    }

    function transcriptionFailure(failure) {
      if (failure?.code === 'speech/transcription-failed') {
        const code = failure.details?.code;
        if (code === 'sign-in-required') return { key: 'error.signIn' };
        if (code === 'api-key-invalid') return { key: 'error.apiKey' };
        if (code === 'rate-limited') return { key: 'error.rateLimited' };
        if (code === 'quota-exceeded') return { key: 'error.quota' };
        if (code === 'service-unavailable') return { key: 'error.serviceUnavailable' };
        if (code === 'timeout') return { key: 'error.timeout' };
        if (code === 'invalid-audio') return { key: 'error.invalidAudio' };
      }
      return { key: 'error.failed', params: { message: failure?.message ?? String(failure) } };
    }

    function truncate(text, max) {
      return text.length > max ? text.slice(0, max) + '…' : text;
    }

    function observeReadiness(scope, onChange) {
      let disposed = false;
      const state = { catalog: null, connected: false };
      const report = (error) => {
        if (disposed) return;
        onChange({ ...state, error: error instanceof Error ? error.message : error ? String(error) : null });
      };
      const stream = scope.remote.$stream({
        name: 'Voice focus guard readiness',
        open: signal => scope.remote.speech.follow(signal),
        ended: () => new RemoteStreamCarrierError('Speech readiness stream ended'),
        carrierFailed: (error) => { state.connected = false; report(error); },
      });
      const observing = (async () => {
        try {
          for await (const item of stream) {
            state.catalog = item.value;
            state.connected = true;
            report(null);
            item.accept();
          }
        } catch (error) {
          if (!disposed) { state.connected = false; report(error); }
        }
      })();
      return async () => {
        disposed = true;
        await stream.dispose();
        await observing;
      };
    }

    function createVoiceManager(scope, readiness) {
      const listeners = new Set();
      const sessions = new Map();
      let phase = 'idle';
      let originSessionId = null;
      let messageKey = null;
      let messageParams;
      let cloud = false;
      let pending = null;
      let current = null;
      let generation = 0;
      const waveformLevels = new Array(80).fill(0);
      let waveformTimer;
      let disposed = false;
      let snapshot = null;

      const nowRecordable = () => readiness.connected && canRecordWith(readiness.catalog);

      function publish() {
        if (disposed) return;
        snapshot = {
          phase,
          originSessionId,
          busy: BUSY.has(phase),
          recordable: nowRecordable(),
          pendingText: pending?.text ?? '',
          pendingPreview: pending ? truncate(pending.text, 160) : '',
          pendingCanInsert: Boolean(pending && sessions.has(pending.sessionId)),
          pendingNoteKey: pending?.noteKey ?? null,
          messageKey,
          messageParams,
          cloud,
        };
        for (const listener of listeners) listener();
      }

      function clearNotice() {
        messageKey = null;
        messageParams = undefined;
      }

      function stopWaveformSampling() {
        if (waveformTimer) { clearInterval(waveformTimer); waveformTimer = undefined; }
      }

      function startWaveformSampling() {
        stopWaveformSampling();
        waveformLevels.fill(0);
        waveformTimer = setInterval(() => {
          if (current?.phase !== 'recording') return;
          waveformLevels.shift();
          waveformLevels.push(current.capture.amplitude());
        }, 50);
      }

      function showError(info) {
        clearNotice();
        current = null;
        phase = 'error';
        messageKey = info.key;
        messageParams = info.params;
        publish();
      }

      function settlePending() {
        clearNotice();
        phase = 'idle';
        originSessionId = null;
        publish();
      }

      function maybeAutoInsert(sessionId) {
        if (!pending || pending.sessionId !== sessionId || pending.autoTried) return;
        const handle = sessions.get(sessionId);
        if (!handle) return;
        const input = handle.getInput();
        if (!input || input.phase !== 'plain') return;
        pending.autoTried = true;
        let inserted = false;
        try { inserted = handle.inputActions.insertText(pending.text, pending.span); } catch { inserted = false; }
        if (!inserted && draftFingerprint(input) === pending.startFingerprint) {
          try { inserted = handle.inputActions.insertText(pending.text, handle.inputActions.captureInsertion()); } catch { inserted = false; }
        }
        if (inserted) {
          pending = null;
          settlePending();
        } else {
          pending.noteKey = 'pendingConflict';
          publish();
        }
      }

      function insertPendingAtCaret() {
        if (!pending) return;
        const handle = sessions.get(pending.sessionId);
        if (!handle) { publish(); return; }
        const input = handle.getInput();
        if (!input || input.phase !== 'plain') {
          pending.noteKey = 'error.insertBusy';
          publish();
          return;
        }
        let inserted = false;
        try { inserted = handle.inputActions.insertText(pending.text, handle.inputActions.captureInsertion()); } catch { inserted = false; }
        if (inserted) {
          pending = null;
          settlePending();
        } else {
          pending.noteKey = 'error.insertFailed';
          publish();
        }
      }

      function discardPending() {
        if (!pending) return;
        pending = null;
        phase = 'idle';
        originSessionId = null;
        clearNotice();
        publish();
      }

      function cancel() {
        if (phase === 'pending') return;
        if (phase !== 'requesting' && phase !== 'recording' && phase !== 'transcribing') return;
        generation++;
        stopWaveformSampling();
        clearNotice();
        const active = current;
        current = null;
        if (active) {
          clearTimeout(active.timer);
          active.abort.abort();
          void active.capture.dispose().catch(() => undefined);
        }
        phase = 'idle';
        originSessionId = null;
        publish();
      }

      function dismiss() {
        if (phase !== 'error') return;
        clearNotice();
        phase = 'idle';
        originSessionId = null;
        publish();
      }

      async function finish() {
        const active = current;
        if (!active || active.phase !== 'recording') return;
        active.phase = 'transcribing';
        clearTimeout(active.timer);
        stopWaveformSampling();
        phase = 'transcribing';
        publish();
        const run = generation;
        let audio;
        try {
          audio = await active.capture.stop(active.maxDurationSeconds);
          if (run !== generation || current !== active) return;
          if (audio.byteLength > active.maxAudioBytes) {
            showError({ key: 'tooLarge' });
            return;
          }
          const result = await scope.remote.speech.transcribe({
            audioBase64: audioBase64(audio),
            providerId: active.selection.providerId,
            language: active.selection.language,
          }, active.abort.signal);
          if (run !== generation || current !== active) return;
          if (!result.ok) {
            showError(transcriptionFailure(result.error));
            return;
          }
          const text = result.value.text;
          if (text === '') {
            showError({ key: 'empty' });
            return;
          }
          current = null;
          pending = {
            sessionId: active.sessionId,
            text,
            span: active.span,
            startFingerprint: active.startFingerprint,
            autoTried: false,
            noteKey: null,
          };
          phase = 'pending';
          clearNotice();
          publish();
          maybeAutoInsert(active.sessionId);
        } catch (failure) {
          if (run !== generation || current !== active) return;
          showError(failure instanceof RecordingError ? captureFailure(failure) : transcriptionFailure(failure));
        } finally {
          if (current === active) current = null;
        }
      }

      async function start(handle) {
        const input = handle.getInput();
        if (!input || input.phase !== 'plain') return;
        const catalog = readiness.catalog;
        if (!catalog || !canRecordWith(catalog)) return;
        const provider = selectedProvider(catalog);
        if (!provider) return;

        clearNotice();
        generation++;
        const run = generation;
        const active = {
          sessionId: handle.sessionId,
          capture: new Recording(() => {}, selectedMicrophoneId()),
          abort: new AbortController(),
          span: handle.inputActions.captureInsertion(),
          startFingerprint: draftFingerprint(input),
          selection: { providerId: catalog.selection.providerId, language: catalog.selection.language },
          cloud: provider.location === 'cloud',
          maxDurationSeconds: catalog.maxDurationSeconds,
          maxAudioBytes: catalog.maxAudioBytes,
          phase: 'requesting',
          timer: undefined,
        };
        current = active;
        cloud = active.cloud;
        originSessionId = handle.sessionId;
        phase = 'requesting';
        messageKey = null;
        messageParams = undefined;
        publish();

        const onError = (failure) => {
          if (current !== active) return;
          generation++;
          clearTimeout(active.timer);
          stopWaveformSampling();
          active.abort.abort();
          showError(captureFailure(failure));
        };

        try {
          await active.capture.start(onError);
          if (run !== generation || current !== active) return;
          active.phase = 'recording';
          phase = 'recording';
          publish();
          startWaveformSampling();
          active.timer = setTimeout(() => {
            if (current === active && phase === 'recording') void finish();
          }, active.maxDurationSeconds * 1000);
        } catch (failure) {
          if (current !== active) return;
          stopWaveformSampling();
          await active.capture.dispose().catch(() => undefined);
          showError(captureFailure(failure));
        }
      }

      function handleMicClick(sessionId) {
        if (disposed) return;
        if (BUSY.has(phase)) return;
        if (!nowRecordable()) return;
        const handle = sessions.get(sessionId);
        if (!handle) return;
        void start(handle);
      }

      function registerSession(handle) {
        sessions.set(handle.sessionId, handle);
        maybeAutoInsert(handle.sessionId);
        publish();
      }

      function unregisterSession(sessionId, handle) {
        if (sessions.get(sessionId) === handle) {
          sessions.delete(sessionId);
          publish();
        }
      }

      function onDocumentKeyDown(event) {
        if (event.key !== 'Escape') return;
        if (phase !== 'requesting' && phase !== 'recording' && phase !== 'transcribing') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        cancel();
      }

      function attach() {
        document.addEventListener('keydown', onDocumentKeyDown, true);
      }

      function dispose() {
        if (disposed) return;
        disposed = true;
        document.removeEventListener('keydown', onDocumentKeyDown, true);
        generation++;
        stopWaveformSampling();
        const active = current;
        current = null;
        if (active) {
          clearTimeout(active.timer);
          active.abort.abort();
          void active.capture.dispose().catch(() => undefined);
        }
        listeners.clear();
        sessions.clear();
      }

      publish();
      return {
        attach,
        dispose,
        readinessChanged() { publish(); },
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        getSnapshot() { return snapshot; },
        registerSession,
        unregisterSession,
        maybeAutoInsert,
        handleMicClick,
        stop() { void finish(); },
        cancel,
        dismiss,
        discardPending,
        insertPendingAtCaret,
        getWaveformLevels() { return waveformLevels; },
      };
    }

    const CSS = `
      .vfg-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); }
      .vfg-spinner { width: 16px; height: 16px; border: 2px solid currentColor; border-right-color: transparent;
        border-radius: 50%; animation: vfg-spin 0.9s linear infinite; flex: none; opacity: 0.8; }
      @keyframes vfg-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .vfg-spinner { animation: none; } }
      .vfg-row { display: flex; align-items: center; gap: 12px; width: 100%; min-width: 0; min-height: 34px; }
      .vfg-mic-anchor { display: inline-flex; flex: none; }
      .vfg-mic { appearance: none; border: 0; width: 28px; height: 28px; padding: 0; border-radius: 50%;
        background: transparent; color: var(--dsw-alias-label-primary); display: inline-flex; align-items: center;
        justify-content: center; flex: none; cursor: pointer; }
      .vfg-mic:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .vfg-mic:disabled { opacity: 0.4; cursor: default; }
      .vfg-mic:focus-visible, .vfg-round:focus-visible, .vfg-text-button:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .vfg-round { appearance: none; border: 0; padding: 0; width: 32px; height: 32px; border-radius: 50%;
        flex: none; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
      .vfg-round:hover { background: var(--dsw-alias-bg-overlay); }
      .vfg-waveform { display: block; flex: 1; width: 0; height: 24px; min-width: 24px;
        color: var(--dsw-alias-label-secondary); }
      .vfg-message { flex: 1; min-width: 0; font-size: 12px; color: var(--dsw-alias-label-secondary);
        overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      .vfg-error { color: var(--dsw-alias-state-error-primary); }
      .vfg-pending-text { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
      .vfg-pending-title { font-size: 12px; color: var(--dsw-alias-label-primary); overflow: hidden;
        white-space: nowrap; text-overflow: ellipsis; }
      .vfg-text-button { appearance: none; flex: none; border: 0.5px solid var(--dsw-alias-border-l1);
        background: transparent; color: var(--dsw-alias-label-primary); height: 28px; padding: 0 10px;
        border-radius: 6px; font-size: 12px; cursor: pointer; }
      .vfg-text-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .vfg-text-button:disabled { opacity: 0.4; cursor: default; }
    `;

    function translate(t, key, params) {
      if (typeof t === 'function') {
        try { return t(key, params); } catch { /* fall through */ }
      }
      const dict = (navigator.language || '').toLowerCase().startsWith('zh') ? zh : en;
      let value = dict[key] ?? en[key] ?? key;
      if (params) for (const [name, replacement] of Object.entries(params)) value = value.replaceAll('{' + name + '}', String(replacement));
      return value;
    }

    function CloseIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }));
    }

    function StopIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 3.5, y: 3.5, width: 9, height: 9, rx: 2, fill: 'currentColor' }));
    }

    function Waveform({ getLevels, label }) {
      const svg = React.useRef(null);
      React.useEffect(() => {
        const lines = Array.from(svg.current.querySelectorAll('line'));
        let frame;
        let previous = -Infinity;
        const draw = (now) => {
          if (now - previous >= 50) {
            previous = now;
            const levels = getLevels();
            for (let index = 0; index < lines.length; index += 1) {
              const height = 1 + Math.min(1, (levels[index] ?? 0) * 5) * 17;
              lines[index].setAttribute('y1', String(20 - height));
              lines[index].setAttribute('y2', String(20 + height));
            }
          }
          frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
      }, [getLevels]);
      return h('svg', {
        ref: svg, className: 'vfg-waveform', viewBox: '0 0 640 40', preserveAspectRatio: 'none',
        role: 'img', 'aria-label': label,
      }, Array.from({ length: 80 }, (_, index) => h('line', {
        key: index, x1: index * 8 + 4, x2: index * 8 + 4, y1: 19, y2: 21,
        stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', opacity: 0.25 + index / 120,
      })));
    }

    function MicIcon() {
      return h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('path', {
          d: 'M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5M8.75 20.5h6.5',
          stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round',
        }));
    }

    function VoiceActivity({ sessionId, inputActions, useInput, locked, onActiveChange, t, voice, openSettings }) {
      const input = useInput(value => value);
      const snap = React.useSyncExternalStore(voice.subscribe, voice.getSnapshot, voice.getSnapshot);
      const latestInput = React.useRef(input);
      latestInput.current = input;
      const handle = React.useMemo(() => ({
        sessionId,
        inputActions,
        getInput: () => latestInput.current,
      }), [sessionId, inputActions]);
      const [setupHint, setSetupHint] = React.useState(false);
      const tr = (key, params) => translate(t, key, params);
      const originIsHere = snap.phase !== 'idle' && snap.originSessionId === sessionId;
      const expanded = originIsHere || setupHint;

      React.useEffect(() => {
        voice.registerSession(handle);
        return () => voice.unregisterSession(sessionId, handle);
      }, [voice, handle, sessionId]);

      React.useEffect(() => {
        if (input.phase === 'plain') voice.maybeAutoInsert(sessionId);
      }, [voice, sessionId, input.phase]);

      React.useLayoutEffect(() => {
        onActiveChange(expanded);
        return () => onActiveChange(false);
      }, [expanded, onActiveChange]);

      React.useEffect(() => {
        if (!expanded) return undefined;
        const timer = setTimeout(() => onActiveChange(true), 0);
        return () => clearTimeout(timer);
      }, [expanded, onActiveChange, sessionId]);

      React.useEffect(() => {
        if (snap.recordable) setSetupHint(false);
      }, [snap.recordable]);

      const startMic = () => {
        if (!snap.recordable) {
          if (!openSettings()) setSetupHint(true);
          return;
        }
        voice.handleMicClick(sessionId);
      };

      if (!expanded) {
        const busyOther = snap.busy && snap.originSessionId !== null && snap.originSessionId !== sessionId;
        const disabled = Boolean(locked) || input.phase !== 'plain' || busyOther;
        const label = busyOther ? tr('busyOther') : (!snap.recordable ? tr('openSetup') : tr('start'));
        return h(React.Fragment, null,
          h('style', null, CSS),
          h('span', { className: 'vfg-mic-anchor', title: label },
            h('button', {
              type: 'button', className: 'vfg-mic', title: label, 'aria-label': label, disabled, onClick: startMic,
            }, h(MicIcon))));
      }

      const round = (label, onClick, icon) => h('button', {
        type: 'button', className: 'vfg-round', title: label, 'aria-label': label, onClick,
      }, icon);
      const cancelButton = round(tr('cancel'), voice.cancel, h(CloseIcon));
      let content;

      if (!originIsHere) {
        content = h('div', { className: 'vfg-row' },
          round(tr('dismiss'), () => setSetupHint(false), h(CloseIcon)),
          h('span', { className: 'vfg-message', role: 'status', title: tr('setupHint') }, tr('setupHint')));
      } else if (snap.phase === 'requesting') {
        content = h('div', { className: 'vfg-row' },
          cancelButton,
          h('span', { className: 'vfg-spinner', 'aria-hidden': true }),
          h('span', { className: 'vfg-message', role: 'status', 'aria-live': 'polite', title: tr('requesting') }, tr('requesting')));
      } else if (snap.phase === 'transcribing') {
        const label = tr(snap.cloud ? 'transcribingCloud' : 'transcribing');
        content = h('div', { className: 'vfg-row' },
          cancelButton,
          h('span', { className: 'vfg-spinner', 'aria-hidden': true }),
          h('span', { className: 'vfg-message', role: 'status', 'aria-live': 'polite', title: label }, label));
      } else if (snap.phase === 'recording') {
        content = h('div', { className: 'vfg-row' },
          cancelButton,
          h(Waveform, { getLevels: voice.getWaveformLevels, label: tr('recording') }),
          round(tr('stop'), voice.stop, h(StopIcon)));
      } else if (snap.phase === 'pending') {
        const sub = snap.pendingNoteKey ? tr(snap.pendingNoteKey) : snap.pendingPreview;
        content = h('div', { className: 'vfg-row' },
          round(tr('discard'), voice.discardPending, h(CloseIcon)),
          h('div', { className: 'vfg-pending-text' },
            h('span', { className: 'vfg-pending-title', role: 'status', 'aria-live': 'polite' }, tr('pendingTitle')),
            h('span', { className: 'vfg-sub', title: snap.pendingText }, sub)),
          snap.pendingCanInsert && h('button', {
            type: 'button', className: 'vfg-text-button', disabled: input.phase !== 'plain', onClick: voice.insertPendingAtCaret,
          }, tr('insertAtCaret')));
      } else if (snap.phase === 'error') {
        const text = tr(snap.messageKey ?? 'error.failed', snap.messageParams);
        content = h('div', { className: 'vfg-row' },
          round(tr('dismiss'), voice.dismiss, h(CloseIcon)),
          h('span', { className: 'vfg-message vfg-error', role: 'status', 'aria-live': 'polite', title: text }, text));
      }

      return h(React.Fragment, null, h('style', null, CSS), content);
    }

    return {
      inject: ['remote', 'slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }));
        ctx.inject(['remote:speech', 'slots', 'locale'], (scope) => {
          const readiness = { catalog: null, connected: false, error: null };
          let voice;
          scope.effect(() => observeReadiness(scope, next => {
            Object.assign(readiness, next);
            voice?.readinessChanged();
          }));

          voice = createVoiceManager(scope, readiness);
          scope.effect(() => {
            voice.attach();
            return () => voice.dispose();
          });

          const openSettings = () => {
            try {
              const navigation = scope.get('pluginNavigation');
              if (navigation && typeof navigation.openBundle === 'function') {
                navigation.openBundle('@deepseek-ai/dsh-experimental-voice-input-bundle');
                return true;
              }
            } catch { /* fall back to the inline hint */ }
            return false;
          };

          scope.slots.inject('conversation.input.activity', () => scope.slots.register({
            name: 'conversation.input.activity',
            priority: -1,
            locale: NS,
            inject: () => ({ voice, openSettings }),
          }, VoiceActivity));
        });
      },
    };
  },
});
