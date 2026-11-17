"""Bounded raster decoding in a credential-free disposable process."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import warnings

MAX_DECODE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
MAX_IMAGE_DIMENSION = 8192
MAX_IMAGE_FRAMES = 120
MAX_TOTAL_FRAME_PIXELS = 32_000_000
IMAGE_DECODE_TIMEOUT = 10
FORMATS = {"PNG": "png", "JPEG": "jpg", "GIF": "gif", "WEBP": "webp"}


class ImageDecodeError(ValueError):
    def __init__(self, message, *, unavailable=False):
        super().__init__(message)
        self.unavailable = unavailable


def decode_image(data):
    from PIL import Image
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data), formats=list(FORMATS)) as image:
            extension = FORMATS[image.format]
            width, height = image.size
            if width < 1 or height < 1 or max(width, height) > MAX_IMAGE_DIMENSION or width * height > MAX_IMAGE_PIXELS:
                raise ImageDecodeError("The picture exceeds the supported dimensions or pixel limit")
            image.verify()
        # verify() checks container integrity; reopen and load actual pixels.
        with Image.open(io.BytesIO(data), formats=list(FORMATS)) as image:
            total_pixels = 0
            for frame in range(MAX_IMAGE_FRAMES + 1):
                try:
                    image.seek(frame)
                except EOFError:
                    break
                if frame == MAX_IMAGE_FRAMES:
                    raise ImageDecodeError("The picture contains too many animation frames")
                width, height = image.size
                total_pixels += width * height
                if max(width, height) > MAX_IMAGE_DIMENSION or width * height > MAX_IMAGE_PIXELS or total_pixels > MAX_TOTAL_FRAME_PIXELS:
                    raise ImageDecodeError("The picture exceeds the supported pixel budget")
                image.load()
        return extension


def validate_image(data):
    from app.core.parser_sandbox import ParserSandboxUnavailable, parser_command
    environment = {key: value for key, value in os.environ.items() if key.upper() in {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "LANG", "LC_ALL"}}
    environment.update({"PYTHON_DOTENV_DISABLED": "1", "PYTHONIOENCODING": "utf-8"})
    try:
        command, _ = parser_command("image_validation")
        result = subprocess.run(command, cwd=Path(__file__).resolve().parents[2], env=environment, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=IMAGE_DECODE_TIMEOUT, check=False)
    except subprocess.TimeoutExpired:
        raise ImageDecodeError("The picture took too long to decode. Try a smaller or simpler image.") from None
    except (OSError, ParserSandboxUnavailable):
        raise ImageDecodeError("Image validation is temporarily unavailable. Please try again later.", unavailable=True) from None
    try:
        if result.returncode:
            raise ImageDecodeError("Image isolation is temporarily unavailable. Please try again later.", unavailable=True)
        report = json.loads(result.stdout)
        if result.returncode or not isinstance(report, dict):
            raise ValueError
        if report.get("unavailable"):
            raise ImageDecodeError("Image validation is temporarily unavailable. Please try again later.", unavailable=True)
        if report.get("error"):
            # Only controlled decoder messages are returned by the child.
            raise ImageDecodeError(report["error"])
        if report.get("extension") not in FORMATS.values():
            raise ValueError
        return report["extension"]
    except (ValueError, TypeError) as exc:
        if isinstance(exc, ImageDecodeError):
            raise
        raise ImageDecodeError("The picture could not be decoded safely. Try a supported raster image.") from None


def main():
    try:
        if sys.platform == "linux":
            import resource
            resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
        data = sys.stdin.buffer.read(MAX_DECODE_BYTES + 1)
        if not data or len(data) > MAX_DECODE_BYTES:
            raise ImageDecodeError("The picture must be nonempty and no larger than 5 MB")
        report = {"extension": decode_image(data)}
    except ImportError:
        report = {"unavailable": True}
    except ImageDecodeError as exc:
        report = {"error": str(exc)}
    except Exception:
        report = {"error": "The picture is malformed, truncated or unsupported"}
    print(json.dumps(report))


if __name__ == "__main__":
    main()
