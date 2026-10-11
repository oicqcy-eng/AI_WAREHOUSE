# Skill 版本治理规范
## 生效日期：2026-10-11

---

## 一、Frontmatter 规范

所有 SKILL.md **必须**包含以下 frontmatter 字段：

```yaml
---
name: skill-name
description: >
  一句话功能描述。
  触发条件：当用户说"关键词"或出现"场景"时触发。
  不要用于：非相关场景说明。
version: 1.0.0
lastUpdated: 2026-10-11
---
```

### 必填字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `name` | string | Skill 标识符，kebab-case |
| `description` | string | 包含触发条件和禁用场景，≤150 字 |
| `version` | semver | 语义化版本（见下文） |
| `lastUpdated` | date | YYYY-MM-DD 格式，实际变更日期 |

### 可选字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `disable-model-invocation` | boolean | 是否禁止模型自行调用工具 |
| `allowed-tools` | array | 允许使用的工具列表 |
| `compatibility` | object | 所需工具和可选工具 |
| `author` | string | 作者名 |
| `license` | string | 许可证类型 |

---

## 二、版本规范

### Semver 格式

```
主版本.次版本.修订号
MAJOR.MINOR.PATCH
```

| 变更类型 | 示例 | 说明 |
|----------|------|------|
| **PATCH** | 1.0.1 → 1.0.2 | 文档修正、拼写错误、小优化 |
| **MINOR** | 1.0.2 → 1.1.0 | 新增功能、新增脚本、新增模板 |
| **MAJOR** | 1.1.0 → 2.0.0 | 破坏性变更、接口重构 |

### 初始版本规则

- 盘点时已存在的 Skill：从 `1.0.0` 开始
- 新创建的 Skill：从 `1.0.0` 开始
- **禁止伪造历史版本**，版本号仅反映当前状态

### lastUpdated 规则

- 仅在**实际修改内容**时更新
- 批量补充字段时，记录补充日期
- 不得为"走流程"而刷新日期

---

## 三、CHANGELOG 规范

### 位置

每个 Skill 目录创建 `CHANGELOG.md`：

```
.claude/skills/<skill-name>/
├── SKILL.md
├── CHANGELOG.md
├── README.md (可选)
└── scripts/ (可选)
```

### 格式

```markdown
# CHANGELOG

所有重要变更记录在本文件。

格式遵循 [Keep a Changelog](https://keepachangelog.com/)。

## [1.1.0] - 2026-10-11

### Added
- 新增视频处理功能（video-ocr.ps1, video-analyze.ps1）
- 新增 slide-render.ps1 脚本

### Changed
- 修复 OCR 时间戳格式化 bug（PS5.1 兼容）

### Fixed
- 修复 video-analyze.ps1 Whisper 参数错误

## [1.0.0] - 2026-10-08

### Added
- 初始版本
- 基础归档学习功能
```

---

## 四、Smoke Test 规范

### 测试目标

关键 Skill 必须具备可重复执行的 smoke test，验证：
1. **触发条件**：是否正确识别用户意图
2. **输入验证**：是否拒绝无效输入
3. **输出结构**：是否返回预期格式
4. **失败处理**：错误时是否给出明确提示

### 测试位置

```
.claude/skills/<skill-name>/tests/
├── smoke.test.js
└── fixtures/ (测试数据)
```

### 测试框架

使用 Node.js 内置 `assert` 模块，无需外部依赖：

```javascript
// smoke.test.js 示例
const assert = require('assert');

// 测试 1: 触发条件
function testTrigger() {
  const userInput = "这个报错帮我排查一下";
  // 断言：shouldTrigger(userInput) === true
}

// 测试 2: 输出结构
function testOutputStructure() {
  const result = generateReport(data);
  assert(result.hasOwnProperty('title'));
  assert(Array.isArray(result.sections));
}
```

### 运行方式

```bash
node .claude/skills/<skill-name>/tests/smoke.test.js
```

---

## 五、变更流程

### 修改 Skill 时必须执行

1. **检查清单**（修改前）
   - [ ] 阅读当前 SKILL.md
   - [ ] 阅读当前 CHANGELOG.md
   - [ ] 运行 smoke test（如有）

2. **执行变更**
   - [ ] 修改 SKILL.md
   - [ ] 更新 CHANGELOG.md
   - [ ] 更新 version 字段

3. **验证**
   - [ ] 运行 smoke test
   - [ ] 人工测试触发条件
   - [ ] 检查 git diff

4. **提交**
   ```bash
   git add .claude/skills/<skill-name>/
   git commit -m "feat(skills/<skill-name>): <变更描述> [vX.Y.Z]"
   ```

---

## 六、当前 Skill 状态

| Skill | 当前版本 | lastUpdated | 测试状态 | CHANGELOG |
|-------|----------|-------------|----------|-----------|
| archive-learning | 待补充 | 待补充 | ❌ | ❌ |
| book-to-skill | 待补充 | 待补充 | ❌ | ❌ |
| contract-keeper | 待补充 | 待补充 | ❌ | ❌ |
| defuddle | 待补充 | 待补充 | ❌ | ❌ |
| delivery-review | 待补充 | 待补充 | ❌ | ❌ |
| report-board | 待补充 | 待补充 | ❌ | ❌ |
| sxh-data-comparison | 待补充 | 待补充 | ❌ | ❌ |
| troubleshoot-mes | 待补充 | 待补充 | ❌ | ❌ |

---

**制定人**：Claude Code
**生效日期**：2026-10-11
**下次审查**：2026-11-11
