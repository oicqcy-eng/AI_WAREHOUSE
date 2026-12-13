---
name: skill-ecosystem-video-toolchain-202612
description: 2026-12 全球 Skill 生态与自动视频工具链选型结论：已核实的关键事实与两处作废口径
metadata:
  node_type: memory
  type: reference
  originSessionId: 1fe5e4ea-1983-42f4-8b78-36702bd2cb90
  modified: 2026-12-12T02:30:30.714Z
---

2026-12 两轮全球深扒（Skill 生态 + 自动视频工具链）中**已直连 GitHub API 核实**的事实：

- Agent Skills 已是开放标准（agentskills.io，Anthropic 发起后捐 Linux 基金会），`npx skills add <owner>/<repo>` 一行可装进 30+ harness。**自建 skill 写成标准 SKILL.md + 独立脚本即可跨 Claude Code/Codex/Cursor/Gemini 复用**（各家私有扩展写进 SKILL.md 会破坏移植）。
- 已核实的头部仓库：obra/superpowers 336,342★ MIT（push 2026-12-11）、mattpocock/skills 344,915★ MIT（push 2026-12-11）、remotion-dev/skills、kajisho5/ffmpeg-skill 15,931★ MIT、heygen-com/hyperframes Apache-2.0、GuanYixuan/pyJianYingDraft Apache-2.0。
- **anthropics/skills 的 star 数未核实**：二手来源在 151k–207k 之间互相矛盾，不得引用具体数字。

**两处已作废/必须避开的口径**（写进任何新方案前先看这条）：
1. **Sora 2 / OpenAI Videos API 已于 2026-09-24 关停**，官方称无一一对应替代品；**Veo 3 / 3 Fast 于 2026-06-30 从 Gemini API 下线、Veo 3.1 Preview 于 2026-10-22 下线**。任何写死 Veo 3.x / Sora 2 的视频方案作废。
2. 剪映自动化 skill 的自动导出**只稳在剪映专业版 ≤5.9**（Windows UI 自动化），不支持国际版 CapCut 与手机版。

**Skill 有效性的对照数据（比"skill 没用"这类结论更可信）**：
- Shcheglov 实测 47 个第三方 skill：40 个让输出变差、5 无感、2 变好。
- 但 SkillsBench（47,150 个去重 skill / 6,323 仓库）：**人工策展 skill 通过率 33.9% → 50.5%（+16.6 分），模型自生成 skill 反而 −1.3 分**。
- 另 214 个社区 skill 审计：73% 得分低于 60/100，首要失效原因是 description 含糊（68%）。

**结论**：skill 有效的前提是「补窄缺口 + 人工策展 + description 写清触发条件」；大而全的人设型 skill 与自生成 skill 无效甚至有害。这与 CLAUDE.md「代码/结构优先于文字规则」及 [[sediment-scope-before-depth]] 一致。

**安全**：第三方 skill 以 agent 权限运行且跨会话持久，投毒可只藏在 description 字段（先于正文被读取）。装前读源码、验 license、优先官方/高活跃仓库。AGPL-3.0 与 `NOASSERTION` 协议对外提供服务时需慎重。

**已落地（2026-12-12，用户决策）**：
- ffmpeg-skill（kajisho5，MIT）已安装到 `.claude/skills/ffmpeg-skill/`，pin 在 commit `b94e605d`（v4.40.16，上游 2026-12-10 更新），嵌套 .git 已删，按 Runtime Deps 锁定版本不可删处理。doctor 实测：94 capabilities、0 required missing，optional 缺 whisper/parakeet（本机 openai-whisper 有 GBK 编码报错）。
- HyperFrames 试装在 `.claude/skills/media-pipeline/labs/hyperframes/`（npm pin 0.10.36），已跑通 26s MES 三段教学片渲染（Chrome headless→FFmpeg），产物 `output/hyperframes-mes-demo.mp4`。
- Windows 坑：本机 `python3` 命令不存在（Store alias 报错），跑 ffmpeg-skill 脚本用 `C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe` 或 `py -3`；npm 网络必须走 proxy 127.0.0.1:7897（`export HTTP_PROXY/HTTPS_PROXY` 一次性设置，不落盘改 npm 配置）。

相关：[[video-reading-capability]]、[[副业方案文档]]、[[副业全球深扒]]
