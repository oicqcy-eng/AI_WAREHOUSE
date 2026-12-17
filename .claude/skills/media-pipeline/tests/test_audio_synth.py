import unittest
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))

from audio_synth import list_voices, generate_speech


class TestAudioSynth(unittest.TestCase):

    def _tmp_path(self, suffix='.mp3'):
        fd, path = tempfile.mkstemp(suffix=suffix)
        os.close(fd)
        return path

    def test_list_voices_returns_chinese_voices(self):
        voices = list_voices()
        zh_voices = [v for v in voices if v.startswith('zh-CN')]
        self.assertGreater(len(zh_voices), 0, "应至少有一个 zh-CN 语音")
        self.assertIn('zh-CN-XiaoxiaoNeural', zh_voices)
        self.assertIn('zh-CN-YunxiNeural', zh_voices)

    @unittest.skipUnless(os.environ.get('MEDIA_PIPELINE_TEST_NETWORK'),
                         "需要网络访问 edge-tts API；设置 MEDIA_PIPELINE_TEST_NETWORK=1 启用")
    def test_generate_speech_creates_file(self):
        out_path = self._tmp_path()
        try:
            duration = generate_speech("你好世界", "zh-CN-XiaoxiaoNeural", out_path)
            self.assertTrue(os.path.exists(out_path), "输出文件应被创建")
            self.assertGreater(duration, 0, "duration 应为正数")
            self.assertGreater(os.path.getsize(out_path), 1024)
        finally:
            if os.path.exists(out_path):
                os.unlink(out_path)

    @unittest.skipUnless(os.environ.get('MEDIA_PIPELINE_TEST_NETWORK'),
                         "需要网络；设置 MEDIA_PIPELINE_TEST_NETWORK=1 启用")
    def test_generate_speech_duration_reasonable(self):
        out_path = self._tmp_path()
        try:
            duration = generate_speech("这是一段测试文本。", "zh-CN-YunxiNeural", out_path)
            self.assertLessEqual(duration, 8.0, f"duration {duration}s 超出预期上限")
            self.assertGreater(duration, 0.5, "duration 应大于 0.5 秒")
        finally:
            if os.path.exists(out_path):
                os.unlink(out_path)


if __name__ == '__main__':
    unittest.main()
