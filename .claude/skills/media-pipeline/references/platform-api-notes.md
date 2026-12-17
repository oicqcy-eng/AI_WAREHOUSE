# 各平台发布 API 摘要（预留，需手动配置 API Key）

## YouTube Data API v3

**准备步骤：**
1. 访问 [Google Cloud Console](https://console.cloud.google.com/)
2. 创建项目 → 启用 "YouTube Data API v3"
3. 创建 OAuth 2.0 凭据（Desktop app 类型）
4. 下载 `client_secret_*.json`，放到 `.claude/skills/media-pipeline/config/youtube_oauth.json`

**Python 依赖：**
```bash
pip install google-auth google-auth-oauthlib google-auth-httplib2 google-api-python-client
```

**上传视频示例：**
```python
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

youtube = build('youtube', 'v3', credentials=creds)
request = youtube.videos().insert(
    part='snippet,status',
    body={
        'snippet': {'title': title, 'description': desc, 'categoryId': '28'},
        'status': {'privacyStatus': 'private'}  # 先设为私密，手动审核后公开
    },
    media_body=MediaFileUpload(video_path, mimetype='video/mp4')
)
response = request.execute()
```

---

## 微信公众号

**限制：** 公众号不支持 API 直接上传视频，需通过微信素材管理 API 先上传图片/视频到素材库，再插入文章。

**替代方案：** 导出视频后，使用第三方工具（如 WeTool、wechaty）模拟登录发布。

---

## B站（哔哩哔哩）

**API 端点：** `https://member.bilibili.com/upstar/create/web/regular/upload`

**前提：** 需要 Cookie（登录态），不适用于自动化长期运行场景。建议手动上传或使用 bcut 客户端。

---

## 抖音

**官方限制：** 抖音不提供 PC 端视频上传 API，仅支持移动端 APP 操作。
**替代方案：** 使用 AutoJS/ADB 模拟手机操作（不稳定，易被封号），或导出后手动上传。

---

## 建议工作流

| 平台 | 推荐方式 | 自动化程度 |
|------|---------|-----------|
| YouTube | Google API | ⭐⭐⭐ 全自动 |
| B站 | 浏览器模拟器 / 手动 | ⭐ 半自动 |
| 微信公众号 | 素材 API + 手动发图文 | ⭐ 半自动 |
| 抖音 | 导出后手动上传 | ❌ 暂不支持自动 |
| 小红书 | 导出后手动上传 | ❌ 暂不支持自动 |

> **注：** 本文件为规划文档，实际接入需在 `scripts/` 下新增对应平台的发布脚本。
