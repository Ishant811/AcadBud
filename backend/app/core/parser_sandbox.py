"""One-file, no-network Linux parser sandbox; production never falls back."""
import os
from pathlib import Path
import sys


class ParserSandboxUnavailable(RuntimeError):
    pass


def configured_parser_mode(app_env, requested_mode):
    """Share the same normalized policy between startup and child creation."""
    environment = app_env.strip().lower()
    if environment not in {"development", "test", "production"}:
        raise ParserSandboxUnavailable("APP_ENV must be development, test or production.")
    mode = requested_mode if requested_mode is not None else ("bubblewrap" if environment == "production" else "process")
    if mode not in {"process", "bubblewrap"} or (environment == "production" and mode != "bubblewrap"):
        raise ParserSandboxUnavailable("Production parsers require bubblewrap isolation.")
    return mode


def parser_command(kind, *, source=None):
    if kind not in {"pdf_extraction", "image_validation"}:
        raise ValueError("Unknown parser")
    mode = configured_parser_mode(os.getenv("APP_ENV", "development"), os.getenv("PARSER_SANDBOX_MODE"))
    if mode == "process":
        return [sys.executable, "-m", f"app.services.{kind}"], str(source) if source else None
    if sys.platform != "linux" or not Path("/usr/bin/bwrap").is_file():
        raise ParserSandboxUnavailable("Parser isolation is unavailable. Ask support to check the Linux sandbox.")
    script = Path(__file__).resolve().parents[1] / "services" / f"{kind}.py"
    command = ["/usr/bin/bwrap", "--unshare-all", "--die-with-parent", "--new-session", "--cap-drop", "ALL",
               "--clearenv", "--ro-bind", "/usr", "/usr"]
    for runtime in ("/lib", "/lib64", "/etc/ld.so.cache"):
        command += ["--ro-bind-try", runtime, runtime]
    prefix = str(Path(sys.prefix).resolve())
    if prefix != "/usr" and not prefix.startswith("/usr/"):
        command += ["--ro-bind", prefix, prefix]
    command += ["--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp",
                "--ro-bind", str(script), "/parser.py", "--chdir", "/tmp",
                "--setenv", "PATH", "/usr/bin:/bin", "--setenv", "LANG", "C.UTF-8",
                "--setenv", "TMPDIR", "/tmp", "--setenv", "PYTHONDONTWRITEBYTECODE", "1",
                "--setenv", "PYTHON_DOTENV_DISABLED", "1"]
    if source is not None:
        # Bind only this job's source, never its directory or backend/.env.
        command += ["--ro-bind", str(Path(source).resolve()), "/input.pdf"]
    command += ["--", sys.executable, "-I", "/parser.py"]
    return command, "/input.pdf" if source is not None else None
