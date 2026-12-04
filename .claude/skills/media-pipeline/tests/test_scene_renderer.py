import unittest
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))

from scene_renderer import render_slide, render_ken_burns_frame
from PIL import Image


class TestSceneRenderer(unittest.TestCase):

    def _tmp_path(self, suffix='.png'):
        fd, path = tempfile.mkstemp(suffix=suffix)
        os.close(fd)
        return path

    def test_render_slide_creates_output(self):
        out = self._tmp_path()
        try:
            render_slide("测试标题", out)
            self.assertTrue(os.path.exists(out), "输出文件应被创建")
            # 显式打开并关闭以验证文件完整
            img = Image.open(out)
            self.assertEqual(img.size, (1280, 720), f"尺寸应为 1280x720，实际 {img.size}")
            self.assertEqual(img.mode, "RGB")
            img.close()  # 必须关闭句柄再删文件（Windows）
        finally:
            if os.path.exists(out):
                os.unlink(out)

    def test_render_slide_chinese_text(self):
        out = self._tmp_path()
        try:
            render_slide("量子计算入门", out)
            self.assertTrue(os.path.exists(out))
            size = os.path.getsize(out)
            self.assertGreater(size, 1000, f"PNG 文件过小: {size} bytes")
        finally:
            if os.path.exists(out):
                os.unlink(out)

    def test_render_slide_custom_size(self):
        out = self._tmp_path()
        try:
            render_slide("自定义尺寸", out, width=640, height=360)
            img = Image.open(out)
            self.assertEqual(img.size, (640, 360))
            img.close()
        finally:
            if os.path.exists(out):
                os.unlink(out)


if __name__ == '__main__':
    unittest.main()
