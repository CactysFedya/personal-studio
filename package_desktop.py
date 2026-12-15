"""Run after npm ci with a native Rust and PyInstaller environment."""
from pathlib import Path
import shutil
import subprocess
import sys

def run(*cmd):
    subprocess.run(cmd,check=True)

host = next(x.split(": ")[1] for x in subprocess.check_output(["rustc","-vV"],text=True).splitlines() if x.startswith("host:"))
ext = ".exe" if sys.platform=="win32" else ""
npm = shutil.which("npm")
run(npm,"run","build")
run(sys.executable,"-m","PyInstaller","--onefile","--name","studio-api","--distpath","build/service",
    "--add-data","dist:dist","--collect-submodules","uvicorn","desktop.py")
folder = Path("src-tauri/binaries")
folder.mkdir(exist_ok=True)
shutil.copy2("build/service/studio-api"+ext, folder / ("studio-api-"+host+ext))
run(npm,"run","tauri","dev" if "--dev" in sys.argv else "build")
