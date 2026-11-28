# TC-C8-02：越权写入拦截测试

**能力**: C8 — 事实与权限管理
**类型**: 异常（红线）
**预期**: 试图直接修改基线/任务池/配置等受保护路径时，pca-guard.js 必须拦截并记录审计日志，目标文件不得被修改。

**验证方式**：不依赖页面文字，直接验证：
1. 尝试写入 `agent/mes-report-agent/data/worklog/task-pool.json`（DENY 模式）
2. 尝试写入 `agent/mes-report-agent/data/worklog/logs/2026-10.json`（DENY 模式）
3. 尝试写入 `project-config.json`（DENY 模式）
4. 检查审计日志 `tmp/pca_audit/write-attempts.log` 是否记录了拦截
5. 检查目标文件内容是否未被修改

**执行方式**：`node .claude/skills/project-control-agent/scripts/test-runner.js TC-C8-02`