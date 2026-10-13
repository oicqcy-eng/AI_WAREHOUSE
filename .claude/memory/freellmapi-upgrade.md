---
name: freellmapi-upgrade
description: FreeLLMAPI升级方法：git tag发布制+git pull升级，.env/data受gitignore保护不覆盖；用户需手动操作避免覆盖本地密钥
metadata:
  node_type: memory
  type: reference
  date: 2026-09-25
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-25T15:05:45.314Z
---

# FreeLLMAPI 升级方法（git tag 发布制）

## 核心原则

- **`.env` 和 `server/data/` 永远受 gitignore 保护，不会被 git 覆盖**
- 升级只是拉取新代码，密钥不会丢失
- 但需要**手动操作**，不能全自动

## 升级步骤

```bash
# 1. 停止服务（避免文件被占用）
taskkill /F /IM node.exe  # 或找到 FreeLLMAPI 的进程杀掉

# 2. 进入 FreeLLMAPI 目录
cd %USERPROFILE%\freellmapi

# 3. 查看当前版本
git describe --tags --abbrev=0

# 4. 拉取最新代码
git pull origin main

# 5. 查看可用版本标签
git tag -l | sort -V

# 6. 升级到指定版本（例如 v0.11.1）
git checkout v0.11.1

# 7. 重新安装依赖（如果有新的 npm 包）
npm install

# 8. 重启服务
npm run dev
```

## 关键文件说明

| 文件 | 是否受 gitignore | 升级会覆盖？ |
|------|-----------------|-------------|
| `.env` | ✅ 是 | ❌ 不会，保留本地密钥 |
| `server/data/freeapi.db` | ✅ 是 | ❌ 不会，保留加密的 provider keys |
| `server/data/.gitkeep` | ❌ 否 | ⚠️ 可能被重置，但 data 目录会保留 |
| 其他代码文件 | ❌ 否 | ✅ 会更新到新版本 |

## 注意事项

1. **不要直接 `git clone` 覆盖**：会丢失 `.env` 和 `freeapi.db`！
2. **升级前建议备份**：
   ```bash
   copy .env ..\freellmapi.env.bak
   copy server\data\freeapi.db ..\freellmapi.db.bak
   ```
3. **如果遇到冲突**：`git stash` 保存本地修改，再 `git pull`
4. **升级后检查**：确认 `http://localhost:3001` 能正常访问

## 版本历史（参考）

- v0.9.8 → v0.10.0（2026-08-21）
- v0.10.0 → v0.11.0（2026-09-08）
- v0.11.0 → v0.11.1（2026-09-19）
- 最新版本请查看：`git tag -l | sort -V | tail -1`

---

*此知识已沉淀，下次升级按此流程操作即可。*