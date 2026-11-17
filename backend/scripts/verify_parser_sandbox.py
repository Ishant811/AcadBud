"""Linux deployment/CI probe: no database, provider, server or real upload."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from app.core.parser_sandbox import parser_command


def verify():
    if os.getenv("PARSER_SANDBOX_MODE") != "bubblewrap":
        raise RuntimeError("Select bubblewrap explicitly for the isolation probe.")
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        canary = root / "host-private-canary"
        canary.write_text("private-canary")
        source = root / "source.pdf"
        source.write_text("only-this-job")
        script = root / "probe.py"
        script.write_text('''import json,os,socket
from pathlib import Path
source_ok=Path('/input.pdf').read_text()=='only-this-job'
try:
 Path(HOST_CANARY).read_bytes(); isolated=False
except (OSError,PermissionError): isolated=True
try:
 Path('/input.pdf').write_text('changed'); readonly=False
except OSError: readonly=True
print(json.dumps({'source_ok':source_ok,'host_file_denied':isolated,'source_readonly':readonly,'network_namespace':os.readlink('/proc/self/ns/net')}))
'''.replace("HOST_CANARY", repr(str(canary))))
        command, _ = parser_command("pdf_extraction", source=source)
        # The probe substitutes a trusted local script for the parser, using
        # exactly the same namespace, filesystem, runtime and environment policy.
        position = command.index("/parser.py")
        command[position - 1] = str(script)
        result = subprocess.run(command, input=b"", stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=15, check=True)
        report = json.loads(result.stdout)
        report["network_isolated"] = report.pop("network_namespace") != os.readlink("/proc/self/ns/net")
        if not all(report.values()) or source.read_text() != "only-this-job":
            raise RuntimeError("Sandbox probe failed.")
        return report


if __name__ == "__main__":
    try:
        print(json.dumps(verify()))
    except Exception:
        print(json.dumps({"error": "Parser sandbox verification failed; do not enable production uploads."}))
        raise SystemExit(1)
