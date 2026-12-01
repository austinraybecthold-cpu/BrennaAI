"""List overlay collisions and candidate workspace instructions without writing files."""

import argparse
import hashlib
from pathlib import Path
import subprocess


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repository", type=Path)
    args = parser.parse_args()
    repository = args.repository.resolve()
    overlay = Path(__file__).resolve().parents[1]
    git = ["git", "-C", str(repository)]
    result = subprocess.run([*git, "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    if result.returncode or Path(result.stdout.strip()).resolve() != repository:
        parser.error("Supply the root of the isolated BrennaAI Git repository")
    subprocess.run([*git, "status", "--short", "--branch"], check=True)
    print("Workspace instructions:", flush=True)
    rules = [repository / name for name in ("AGENTS.md", "GEMINI.md")]
    rules.extend((repository / ".agents" / "rules").glob("*.md"))
    for rule in rules:
        if rule.is_file():
            print(rule.relative_to(repository))

    print("Overlay paths:")
    for source in sorted(overlay.rglob("*")):
        relative = source.relative_to(overlay)
        if not source.is_file() or any(part.startswith(".") or part == "__pycache__" for part in relative.parts):
            continue
        target = repository / relative
        if repository not in target.resolve().parents or target.is_symlink():
            status = "review link"
        elif not target.exists():
            status = "add candidate"
        elif target.is_file() and digest(source) == digest(target):
            status = "identical"
        else:
            status = "merge manually"
        print(f"{status:16} {relative}")


def digest(path: Path) -> bytes:
    with path.open("rb") as contents:
        return hashlib.file_digest(contents, "sha256").digest()


if __name__ == "__main__":
    main()
