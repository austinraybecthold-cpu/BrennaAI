"""Run the BrennaAI reference checks and save a concise UTF-8 report."""

from pathlib import Path
import subprocess
import sys


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    commands = (
        ("Reference tests", ("-m", "unittest", "discover", "-s", "tests", "-v")),
        ("Workflow demo", ("-m", "reference_workflow.demo")),
    )
    report = ["BrennaAI handoff verification (local fixtures)", f"Python {sys.version.split()[0]}"]
    failed = False
    for label, arguments in commands:
        result = subprocess.run(
            [sys.executable, *arguments], cwd=root, capture_output=True,
            encoding="utf-8", errors="replace", check=False,
        )
        failed |= result.returncode != 0
        report.extend([
            "", f"{label} | exit {result.returncode}",
            "python " + " ".join(arguments), result.stdout.strip(), result.stderr.strip(),
        ])
    report.append("\nResult: " + ("FAIL" if failed else "PASS"))
    body = "\n".join(report) + "\n"
    (root / "VERIFICATION_REPORT.txt").write_text(body, encoding="utf-8")
    print(body, end="")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
