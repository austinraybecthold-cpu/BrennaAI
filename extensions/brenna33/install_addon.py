"""Stage this add-on under extensions/brenna33 without modifying existing app code.

python install_addon.py --project /path/to/current/project --apply
Without --apply, prints a dry-run summary. Dependencies are never installed by this script.
"""

import argparse
import hashlib
import json
import shutil
import tempfile
from pathlib import Path

IGNORED = {
    "node_modules",
    ".venv",
    ".git",
    ".mypy_cache",
    ".ruff_cache",
    ".pytest_cache",
    "__pycache__",
    "data",
    "dist",
}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", type=Path, required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    project = args.project.resolve(strict=True)
    if not project.is_dir():
        raise SystemExit("Project must be an existing directory")
    target = project / "extensions" / "brenna33"
    if target.is_relative_to(root) or root.is_relative_to(target):
        raise SystemExit("Source and destination must be separate")
    files = [
        p
        for p in root.rglob("*")
        if p.is_file()
        and not any(part in IGNORED for part in p.relative_to(root).parts)
        and not p.name.startswith(".env")
        and not p.name.endswith((".pyc", ".tsbuildinfo"))
    ]
    manifest = json.loads((root / "DELIVERY_MANIFEST.json").read_text())
    for entry in manifest["files"]:
        path = root / entry["path"]
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
            raise SystemExit("Source checksum verification failed: " + entry["path"])
    print("Verified", len(manifest["files"]), "manifest entries. Destination:", target)
    if not args.apply:
        print(
            "Dry run only. Add --apply to stage the extension; existing application files remain untouched."
        )
        return
    if target.parent.is_symlink():
        raise SystemExit("Destination parent must not be a symlink")
    if target.exists():
        if all(
            (target / p.relative_to(root)).is_file()
            and not (target / p.relative_to(root)).is_symlink()
            and (target / p.relative_to(root)).read_bytes() == p.read_bytes()
            for p in files
        ):
            print("Identical add-on already staged. Nothing overwritten.")
            return
        raise SystemExit(
            "Destination exists with different files. No files overwritten; merge differences explicitly."
        )
    target.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix="brenna33-stage-", dir=target.parent))
    try:
        for source in files:
            destination = stage / source.relative_to(root)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)
        stage.rename(target)
    finally:
        if stage.exists():
            shutil.rmtree(stage)
    print("Staged extension. Read START_HERE.md and ANTIGRAVITY_APPLY_33.txt inside it.")


if __name__ == "__main__":
    main()
