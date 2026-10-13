---
name: git-github-needs-proxy
description: git 直连 github 被墙且不读 Windows 系统代理；已给 github 单独配 127.0.0.1:7897，换机需重配
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c95a0f6-6397-49bb-a35f-dec01a2d40a7
  modified: 2026-09-14T15:10:00.396Z
---

**现象**：`git push` 报 `schannel: failed to receive handshake, SSL/TLS connection failed`。不是 git 坏、不是 key 坏——**git 直连 github.com 被墙**（TCP 443 能连上，TLS ClientHello 被重置）。

**关键坑**：系统代理是开着的（`HKCU:\...\Internet Settings` → `ProxyEnable=1`, `ProxyServer=127.0.0.1:7897`, Clash Verge / verge-mihomo），**但 git 不读 Windows 系统代理**，也不读 `http_proxy` 环境变量对 schannel 生效——所以浏览器能开 github、git 就是推不上去。

**2026-09-14 修复**（只作用于 github，不影响内网 MES 库和其他 remote）：
```bash
git config --global http.https://github.com.proxy http://127.0.0.1:7897
# 撤销: git config --global --unset http.https://github.com.proxy
```

**排障顺序**（下次再遇到别从 git 找原因）：
1. 先 `curl -s -o /dev/null -w "%{http_code}" -x http://127.0.0.1:7897 https://github.com` → 200 说明代理链路好，是 git 没走代理
2. `curl https://www.baidu.com` 通但 github 不通 → 出网正常，只是 github 被墙
3. 代理转发不出去时看 `%APPDATA%\io.github.clash-verge-rev.clash-verge-rev\logs\latest.log`：出现 `[订阅更新] ... 404 Not Found` / `Timer task timed out` 说明**机场订阅挂了**（节点可能仍活着，但订阅更新失败）

**换机缺口**：这条配置在 `~/.gitconfig`，**仓库外**，换机后要重配——同属 [[bootstrap-config-hub]] 那类"仓库外依赖层"。Clash 本身也是独立软件，需另装。
