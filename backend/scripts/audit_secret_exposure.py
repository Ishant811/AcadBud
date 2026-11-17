"""Read-only heuristic scan. Output locations/types only, never matched values.

Includes tracked/untracked/ignored project files and all blobs reachable from
local Git refs. Dependency environments and .git internals are excluded from
the filesystem pass. This is a supplement to a dedicated secret scanner.
"""
import argparse
import base64
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
EXCLUDED = {".git", "node_modules", ".venv", "venv", ".audit-venv", "__pycache__"}
PATTERNS = {
    "private-key": re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----"),
    "aws-access-key": re.compile(rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    "google-api-key": re.compile(rb"\bAIza[0-9A-Za-z_-]{35}\b"),
    "github-token": re.compile(rb"\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b"),
    "supabase-secret-key": re.compile(rb"\bsb_secret_[A-Za-z0-9_-]{20,}\b"),
}
JWT = re.compile(rb"\beyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+\b")
ENV_SECRET = re.compile(rb"(?im)^[ \t]*(?:export[ \t]+)?(?:[A-Z_]*(?:SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ROLE_KEY|API_KEY)|DATABASE_URL)[ \t]*=[ \t]*[\"']?([^\r\n]*)")
PLACEHOLDERS = (b"replace", b"example", b"your_", b"your-", b"placeholder", b"changeme", b"test", b"<")


def findings(data: bytes, path: str):
    result = set()
    for kind, pattern in PATTERNS.items():
        if pattern.search(data):
            result.add(kind)
    for match in JWT.finditer(data):
        try:
            payload = json.loads(base64.urlsafe_b64decode(match[1] + b"=" * (-len(match[1]) % 4)))
            if payload.get("role") == "service_role":
                result.add("supabase-service-role-jwt")
        except (ValueError, TypeError, AttributeError):
            pass
    if Path(path).name.startswith(".env") or path.endswith(".env"):
        for match in ENV_SECRET.finditer(data):
            value = match[1].strip().strip(b"\"'").lower()
            if value.startswith((b"#", b"sqlite:")):
                continue
            if len(value) >= 12 and not any(marker in value for marker in PLACEHOLDERS):
                result.add("environment-secret-setting")
    return sorted(result)


def worktree_files(directory):
    for path in directory.iterdir():
        if path.is_symlink():
            continue
        if path.is_dir():
            if path.name not in EXCLUDED:
                yield from worktree_files(path)
        elif path.is_file():
            yield path


def scan(history=False):
    entries = []
    files = 0
    for path in worktree_files(ROOT):
        relative = path.relative_to(ROOT).as_posix()
        data = path.read_bytes()
        files += 1
        for kind in findings(data, relative):
            entries.append({"scope": "worktree", "path": relative, "type": kind})
    blobs = 0
    if history:
        objects = subprocess.check_output(["git", "rev-list", "--objects", "--all"], cwd=ROOT).splitlines()
        process = subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        try:
            for record in objects:
                oid, _, raw_path = record.partition(b" ")
                process.stdin.write(oid + b"\n")
                process.stdin.flush()
                header = process.stdout.readline().split()
                size = int(header[2])
                data = process.stdout.read(size)
                process.stdout.read(1)
                if header[1] != b"blob":
                    continue
                blobs += 1
                path = raw_path.decode("utf-8", errors="replace")
                for kind in findings(data, path):
                    entries.append({"scope": "history", "object": oid.decode("ascii"), "path": path, "type": kind})
                if Path(path).name == ".env" or path.endswith((".db", ".pem", ".p12", ".pfx")):
                    entries.append({"scope": "history", "object": oid.decode("ascii"), "path": path, "type": "sensitive-file-name"})
        finally:
            process.stdin.close()
            process.stdout.close()
            process.wait()
    return {"worktree_files": files, "history_blobs": blobs, "findings": entries}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--history", action="store_true")
    parser.add_argument("--fail-on-findings", action="store_true")
    args = parser.parse_args()
    report = scan(args.history)
    print(json.dumps(report, indent=2))
    if args.fail_on_findings and report["findings"]:
        sys.exit(1)
