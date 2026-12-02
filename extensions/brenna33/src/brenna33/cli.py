import argparse
import json
import os
import secrets
from pathlib import Path
from uuid import uuid4


def load_env(path: Path) -> None:
    for line in path.read_text().splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        key, separator, value = line.partition("=")
        if not separator or key not in ("BRENNA33_TOKENS_JSON", "BRENNA33_STORE"):
            raise ValueError("Unexpected local environment entry")
        os.environ.setdefault(key, value)


def main() -> None:
    parser = argparse.ArgumentParser(description="Offline BrennaAI research extension")
    commands = parser.add_subparsers(dest="command", required=True)
    init = commands.add_parser("init")
    init.add_argument("--env", type=Path, default=Path(".env.research33"))
    serve = commands.add_parser("serve")
    serve.add_argument("--env", type=Path, default=Path(".env.research33"))
    serve.add_argument("--port", type=int, default=8011)
    args = parser.parse_args()
    if args.command == "init":
        token = secrets.token_urlsafe(40)
        identities = {token: {"tenant": str(uuid4()), "user_id": str(uuid4()), "role": "owner"}}
        data = (
            "BRENNA33_TOKENS_JSON="
            + json.dumps(identities, separators=(",", ":"))
            + "\nBRENNA33_STORE=./data/research33.sqlite3\n"
        )
        with args.env.open("x") as f:
            f.write(data)
        args.env.chmod(0o600)
        print(
            "Created local credentials in",
            args.env,
            ". Token not printed. Open the file locally to use /desk.",
        )
    else:
        if not 1024 <= args.port <= 65535:
            raise SystemExit("Choose port 1024-65535")
        load_env(args.env)
        import uvicorn

        from .api import create_app

        uvicorn.run(create_app(), host="127.0.0.1", port=args.port, access_log=False)


if __name__ == "__main__":
    main()
