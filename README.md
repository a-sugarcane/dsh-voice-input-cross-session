# DSH Voice Input · Cross-Session Continuity

**DSH 语音输入 · 跨对话续录** — keeps DeepSeek Harness Desktop's built-in voice input recording across **window switches and conversation (Session) switches**, then returns the transcript to the draft of the conversation where recording started.

Search terms: cross-session voice input, voice input persistence, uninterrupted dictation, background dictation, continue recording after switching conversation, transcript back to original draft. 中文检索词：DeepSeek Harness 语音输入、DSH 语音输入、跨对话续录、跨会话续录、切换对话不打断、录音不中断、后台听写、回填原对话草稿。

## Install

Requires DeepSeek Harness Desktop `0.4.0-rc.2` and the official **Voice input** bundle enabled.

1. Download `voice-focus-guard-1.3.0.zip` and `voice-focus-guard-1.3.0.zip.sha256` from the [latest release](https://github.com/a-sugarcane/dsh-voice-input-cross-session/releases/latest).
2. Verify the zip checksum, then extract it to a permanent directory such as `~/DSH-Plugins/voice-focus-guard`.
3. In DeepSeek Harness, open the Plugins page, choose **Add plugin**, and select the extracted `voice-focus-guard` folder. Enable it.
4. Do not move or delete the extracted folder: the profile links to that source directory. Reload or restart DeepSeek if an update is not picked up immediately.

This is an unofficial community plugin and is not affiliated with DeepSeek. Project code is MIT-licensed; see [LICENSE](LICENSE). The upstream MIT license for adapted audio and waveform code is reproduced in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Why it exists

The shipped voice input keeps its recorder inside the current conversation's composer. Switching Sessions unmounts the component and its `useEffect` cleanup stops the microphone and drops the recording; window blur and page hiding also cancel it.

This plugin does not modify the installed app. It moves the recorder into a plugin-owned global manager that does not unmount with a conversation. The recording controls stay inline in the composer toolbar (no floating window). They appear only in the conversation where recording started; other conversations show no recording UI while the recording keeps running in the background.

## Behavior

- If the official speech provider is not ready, clicking the microphone opens the official Voice input bundle details page (when navigation is available) or shows a one-line hint to finish preparation/sign-in.
- Once ready, clicking the microphone starts recording. The composer toolbar shows an official-style row: cancel (X), live waveform, and Stop. It belongs to the conversation where recording started.
- Switching to another conversation or another app while recording does not cancel it. Other conversations show no pill or recording row; their microphone is dimmed so a second recording cannot start accidentally.
- Returning to the original conversation shows the still-running row. Stopping transcribes through the official speech service and inserts the text into that conversation's draft; it is never sent automatically.
- The waveform is sampled by the plugin's background recorder manager, independent of which conversation is visible. Switch away and back to see the recent roughly four-second level history continue; older samples scroll out.
- After a successful insertion the row immediately returns to the microphone; there is no lingering success toast taking up the toolbar.
- If you stop while in another conversation, or the original draft changed before the transcript is ready, the result waits and offers “Insert at current cursor” / “Discard”. If the original conversation was closed, returning to it attempts automatic insertion.
- The official maximum recording duration still applies.
- Audio and pending transcripts live only in renderer memory. Reloading or closing the window, or disabling this plugin, discards the active recording or pending result.
- Only one plugin recording can exist at a time. Clicking the microphone while it is busy is ignored; use Stop/Cancel on the row or Escape.
- Edge case: if you delete the original conversation while a recording or transcript is pending, the result is not moved to another conversation and other microphones may remain dimmed. Disable and re-enable this plugin to drop the active recording or held result.
- No audio is stored and the plugin adds no network requests. Transcription uses the official voice provider and language selection (cloud providers still send audio through the official flow). The microphone follows the official voice plugin's saved preference, falling back to the system default.

## Relationship to the official UI

- The official “Voice input” bundle must stay enabled: it provides the speech service, provider readiness, settings, and model/account configuration.
- This plugin registers its toolbar activity in the `conversation.input.activity` single slot at a lower priority, so it **replaces** the official microphone/recording row (the original component is no longer rendered).
- The official built-in setup dialog is no longer shown. When speech is not ready, this plugin instead opens the official Voice input bundle details or shows a hint.
- Disabling this plugin under Settings → Plugins restores the stock microphone and recording row.

## Turning it off

Disable the plugin under Settings → Plugins (its in-app label in 1.3.0 is “Voice focus guard” / 「语音录音防中断」). Restart DeepSeek once if the change is not picked up immediately.

## Compatibility

Written for DeepSeek Desktop `0.4.0-rc.2`. It depends on the official voice input package's `remote:speech` service (`follow` / `transcribe`), the `conversation.input.activity` slot, standard slot APIs, and the slot-priority override mechanism. After a DSH upgrade, compare with the new official voice input source and adapt; the relevant points are `VoiceActivity`, `observeReadiness`, and the returned `inject` in `client.js`.

The capture/resampling and waveform code is adapted from the MIT-licensed `@deepseek-ai/dsh-experimental-client-ui-voice-input` package shipped with DeepSeek Harness.
