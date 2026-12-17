# 中文 TTS 语音选项

数据来源：Microsoft Edge TTS (edge-tts) 官方 voice list。

## 推荐音色

| Voice ID | 性别 | 风格 | 适用场景 |
|----------|------|------|---------|
| `zh-CN-XiaoxiaoNeural` | 女 | 亲切自然 | 科普、教育、vlog |
| `zh-CN-YunxiNeural` | 男 | 新闻播报 | 资讯、教程、正式内容 |
| `zh-CN-YunjianNeural` | 男 | 综艺解说 | 轻松活泼、产品介绍 |
| `zh-CN-XiaoyiNeural` | 女 | 温柔甜美 | 情感类、故事讲述 |
| `zh-CN-YunyangNeural` | 男 | 稳重专业 | 商务汇报、技术讲解 |

## 获取全部可用中文语音

```powershell
"C:/Users/Administrator/AppData/Local/Programs/Python/Python311/python.exe" -c "
import asyncio, edge_tts
async def main():
    voices = await edge_tts.list_voices()
    for v in voices:
        if 'zh-CN' in v['Locale']:
            print(f\"{v['ShortName']} | {v['Gender']} | {v['Locale']}\")
asyncio.run(main())
"
```

## 语速调节

edge-tts 支持 rate 参数：
- 加速：`--rate="+20%"`（最快约 +100%）
- 减速：`--rate="-10%"`（最慢约 -50%）

默认语速适合大多数场景；知识科普类建议 -5% ~ -10%（让听众有更多消化时间）。

## 音量调节

用 ffmpeg 后处理统一音量：
```bash
ffmpeg -i input.mp3 -af "volume=1.2" output.mp3
```
