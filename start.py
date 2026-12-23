"""Start the prediction service and the web app together.

python start.py          development, reloads on change
python start.py --demo   builds first, then runs the fast production version
"""

import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
WINDOWS = os.name == "nt"
PYTHON = ROOT / ".venv" / ("Scripts/python.exe" if WINDOWS else "bin/python")
NPM = shutil.which("npm")


def stop(process: subprocess.Popen) -> None:
    if process.poll() is not None:
        return
    if WINDOWS:
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
    else:
        os.killpg(process.pid, signal.SIGTERM)


def main() -> int:
    if not PYTHON.exists():
        sys.exit("No .venv found. Follow the setup steps in README.md first.")
    if NPM is None or not (WEB / "node_modules").exists():
        sys.exit("Web packages are missing. Run: cd web && npm install")

    demo = "--demo" in sys.argv
    if demo:
        subprocess.run([NPM, "run", "build"], cwd=WEB, check=True)

    api = [str(PYTHON), "-m", "uvicorn", "api.main:app", "--host", "127.0.0.1", "--port", "8000"]
    web = [NPM, "run", "start" if demo else "dev", "--", "--hostname", "127.0.0.1", "--port", "3000"]
    options = {} if WINDOWS else {"start_new_session": True}
    processes = [
        subprocess.Popen(api if demo else [*api, "--reload"], cwd=ROOT, **options),
        subprocess.Popen(web, cwd=WEB, **options),
    ]
    print("\nRoostworth is starting on http://127.0.0.1:3000  (Ctrl+C stops both)\n")
    try:
        while all(process.poll() is None for process in processes):
            time.sleep(0.5)
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in processes:
            stop(process)


if __name__ == "__main__":
    sys.exit(main())
