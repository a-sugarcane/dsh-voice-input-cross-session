# DSH 语音输入 · 跨对话续录

**DSH 语音输入跨对话续录**：让 DeepSeek Harness Desktop（DSH）自带的语音输入在**切换对话（Session）、切换窗口或最小化后继续录音**（跨会话续录 / 后台听写），并在识别完成后把文字送回发起录音的那条对话草稿，不自动发送。

检索词：跨对话续录、跨会话续录、DeepSeek Harness 语音输入、DSH 语音输入、切换对话不打断、切换窗口录音不中断、后台听写、语音输入持久化、回填原对话草稿；English: cross-session voice input, voice input persistence, uninterrupted dictation, background dictation.

## 安装

需要 DeepSeek Harness Desktop `0.4.0-rc.2`，并保持官方「语音输入」Bundle 启用。

1. 从 [最新 Release](https://github.com/a-sugarcane/dsh-voice-input-cross-session/releases/latest) 下载 `voice-focus-guard-1.3.0.zip` 和 `voice-focus-guard-1.3.0.zip.sha256`。
2. 核对 SHA-256 后解压到长期保留的目录，例如 `~/DSH-Plugins/voice-focus-guard`。
3. 在 DeepSeek Harness 的插件页选择「添加插件」，选中解压后的 `voice-focus-guard` 文件夹，安装并启用。
4. 不要移动或删除解压后的源目录：DSH profile 会链接到该目录。更新后若界面未立即生效，请重载或重启 DeepSeek。

本插件为非官方社区插件，与 DeepSeek 无隶属关系。项目代码采用 MIT 许可证，见 [LICENSE](LICENSE)；官方 MIT 代码来源与许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 为什么需要它

官方语音输入组件把录音状态放在当前对话的输入区里，切换 Session 时组件卸载，`useEffect` cleanup 会停止麦克风并丢弃录音；窗口失焦/页面隐藏时也会取消。

本插件不修改官方安装包，而是把录音器放进插件自己的、不随对话卸载的全局管理器。界面仍然嵌在输入区工具栏里（不是悬浮窗）：只有在发起录音的那条对话里才会显示录音条；切到别的对话时不显示录音 UI，但后台继续录。

## 行为

- 官方语音识别 provider 仍未就绪时，点击麦克风会打开官方「语音输入」Bundle 的详情页（若可导航）或显示一行提示，让你去完成模型准备/登录。
- 就绪后点击麦克风开始录音：输入区工具栏出现同官方样式的录音条——取消（X）、实时波形、停止按钮。它只属于发起录音的那条对话。
- 录音期间切到别的对话或别的应用窗口，录音继续；别的对话不会出现悬浮窗或录音条，那里的麦克风按钮会置灰，避免误开第二段录音。
- 回到发起录音的对话会看到仍在工作的录音条；点停止后使用官方语音服务转写，结果插入该对话的草稿（不自动发送）。
- 波形采样由后台录音管理器负责，不依赖当前显示的是哪条对话：切到别的对话再切回来，会接着显示最近约 4 秒的起伏记录并继续滚动（超过 4 秒的旧波形会自然滚走）。
- 插入成功后录音条立即收起回到麦克风，不再额外停留「已插入」提示占用工具栏。
- 若停止时不在原对话，或转写完成后切回了原对话而草稿已变化：结果会挂起，在对应位置给出「按当前光标插入 / 丢弃」。原对话未打开时，切回后会自动尝试插入。
- 最长录音时长仍由官方语音服务限制。
- 录音和待插入结果只存在于当前窗口内存中。刷新/关闭 DeepSeek 窗口、或禁用本插件会让正在录的音频或未插入的结果丢失。
- 同一时间只支持一段插件录音；录音期间再点麦克风按钮会被忽略，请使用录音条上的停止/取消或 Esc。
- 边角情况：若在录音或待插入结果期间删除发起录音的原对话，结果不会转移到别的对话，其他对话的麦克风可能保持置灰；此时禁用再启用本插件可以清掉当前插件录音或挂起结果。
- 插件不保存音频、不增加网络请求；转写沿用官方语音输入当时选中的 provider 和语言（如果选的是云端识别，音频按官方流程发给 DeepSeek）。麦克风优先使用官方语音插件保存的输入设备，取不到则用系统默认输入。

## 与官方界面的关系

- 官方「语音输入」Bundle 必须保持启用：它提供语音服务、provider 准备状态、设置页面和模型/账号配置。
- 本插件在 `conversation.input.activity` 这个 single 槽位以更低的优先级注册自己的工具栏活动，因此会**替换**官方的麦克风/录音条（官方原来的组件不再渲染）。
- 语音未就绪时，不再出现官方自己的安装引导对话框；本插件会改用打开官方语音 Bundle 详情页或显示提示来代替。
- 在「设置 → 插件」禁用本插件后，官方原来的麦克风和录音条自动恢复。

## 关闭方式

在「设置 → 插件」中禁用「语音录音防中断」；若没有立即生效，重启一次 DeepSeek。

## 兼容性

按 DeepSeek Desktop `0.4.0-rc.2` 编写。依赖官方语音输入包挂载的 `remote:speech` 服务（`follow` / `transcribe`）、`conversation.input.activity` 槽位、`conversation.input.dock` 等标准接口，以及 `ctx.slots` 的优先级覆盖机制。升级 DSH 后若官方改动这些接口或槽位，需要对照新版本官方语音输入源码调整；改动点见 `client.js` 中的 `VoiceActivity`、`observeReadiness` 和返回的 `inject`。

适配的录音/重采样与波形显示代码改写自 DeepSeek Harness 的 MIT 许可包 `@deepseek-ai/dsh-experimental-client-ui-voice-input`。
