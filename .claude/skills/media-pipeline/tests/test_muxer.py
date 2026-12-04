import unittest
import os
import sys
import subprocess
import shutil

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))

from muxer import slide_to_video, concat_scenes

# 动态查找 ffmpeg（与脚本保持一致）
def _find_ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    candidates = [
        r"C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe",
        r"C:\Program Files\ffmpeg\bin\ffmpeg.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise RuntimeError("ffmpeg not found")

FFMPEG = _find_ffmpeg()


class TestMuxer(unittest.TestCase):

    def test_ffmpeg_accessible(self):
        # shell=True 处理路径含空格的情况
        result = subprocess.run(
            [FFMPEG, '-version'],
            capture_output=True, text=True,
            shell=(os.sep in FFMPEG and ' ' in FFMPEG)
        )
        self.assertEqual(result.returncode, 0, f"ffmpeg 应可执行，stderr: {result.stderr[:200]}")
        self.assertIn('ffmpeg version', result.stdout.lower())

    def test_concat_scenes_signature_exists(self):
        self.assertTrue(callable(concat_scenes))
        self.assertTrue(callable(slide_to_video))

    def test_muxer_module_imports_cleanly(self):
        """验证 muxer 模块导入无错误"""
        import muxer
        self.assertTrue(hasattr(muxer, 'slide_to_video'))
        self.assertTrue(hasattr(muxer, 'concat_scenes'))
        self.assertTrue(hasattr(muxer, '_get_audio_duration'))


if __name__ == '__main__':
    unittest.main()
