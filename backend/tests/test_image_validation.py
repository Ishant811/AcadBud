import hashlib
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image
from app.services import image_validation as decoder
from app.services import images


def picture(format="PNG", *, size=(8, 8), frames=1):
    output = io.BytesIO()
    items = [Image.new("RGB", size, (index % 256, 255, 0)) for index in range(frames)]
    try:
        options = {"save_all": True, "append_images": items[1:], "duration": 20, "loop": 0} if frames > 1 else {}
        items[0].save(output, format=format, **options)
        return output.getvalue()
    finally:
        for item in items:
            item.close()


class ImageValidationTests(unittest.TestCase):
    def test_all_supported_formats_decode_in_real_children_without_changing_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            for format, suffix in [("PNG", "png"), ("JPEG", "jpg"), ("GIF", "gif"), ("WEBP", "webp")]:
                data = picture(format)
                name = images.save_image(data, Path(directory))
                self.assertEqual(name, hashlib.sha256(data).hexdigest()[:32] + "." + suffix)
                self.assertEqual((Path(directory) / name).read_bytes(), data)

    def test_animated_gif_and_webp_remain_supported(self):
        for format, expected in [("GIF", "gif"), ("WEBP", "webp")]:
            data = picture(format, frames=3)
            self.assertEqual(decoder.validate_image(data), expected)

    def test_signature_only_and_truncated_images_never_reach_storage(self):
        valid = picture()
        for data in [b"\x89PNG\r\n\x1a\nprivate parser fixture", b"\xff\xd8\xffinvalid", valid[:30], b"GIF89ainvalid", b"RIFF0000WEBPinvalid"]:
            with patch.object(images, "SUPABASE_STORAGE_CONFIGURED", True), patch.object(images, "_storage_client") as storage:
                with self.assertRaises(images.ImageError) as caught:
                    images.save_image(data)
                self.assertNotIn("private parser fixture", str(caught.exception))
                storage.assert_not_called()

    def test_dimension_and_animation_limits_reject_small_compressed_bombs(self):
        with tempfile.TemporaryDirectory() as directory:
            for data in [picture(size=(8193, 1)), picture(size=(4001, 4000)), picture("GIF", frames=121)]:
                with self.assertRaises(images.ImageError):
                    images.save_image(data, Path(directory))
            self.assertEqual(list(Path(directory).iterdir()), [])

    def test_total_frame_pixel_budget_is_checked(self):
        data = picture("GIF", size=(20, 20), frames=3)
        with patch.object(decoder, "MAX_TOTAL_FRAME_PIXELS", 800):
            with self.assertRaisesRegex(decoder.ImageDecodeError, "pixel budget"):
                decoder.decode_image(data)

    def test_real_timeout_child_is_terminated(self):
        original = subprocess.Popen
        children = []
        def sleeping_child(command, **kwargs):
            child = original([sys.executable, "-c", "import time; time.sleep(60)"], **kwargs)
            children.append(child)
            return child
        with patch.object(decoder.subprocess, "Popen", side_effect=sleeping_child), patch.object(decoder, "IMAGE_DECODE_TIMEOUT", 0.1):
            with self.assertRaisesRegex(decoder.ImageDecodeError, "too long"):
                decoder.validate_image(picture())
        self.assertIsNotNone(children[0].poll())

    def test_missing_decoder_is_reported_as_unavailable(self):
        failure = decoder.ImageDecodeError("Image validation is temporarily unavailable", unavailable=True)
        with patch.object(images, "validate_image", side_effect=failure):
            with self.assertRaises(images.ImageValidationUnavailable):
                images.save_image(picture())
