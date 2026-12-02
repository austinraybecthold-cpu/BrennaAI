"""Creates local-only secrets once; never overwrites existing credentials."""

import secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
path = root / ".env"
if path.exists():
    raise SystemExit(".env already exists; preserving current credentials")
owner, app = secrets.token_hex(24), secrets.token_hex(24)
text = (root / ".env.example").read_text()
replacements = {
    "POSTGRES_PASSWORD=GENERATE_WITH_INIT_SCRIPT": "POSTGRES_PASSWORD=" + owner,
    "APP_DB_PASSWORD=GENERATE_WITH_INIT_SCRIPT": "APP_DB_PASSWORD=" + app,
    "postgresql://postgres:GENERATED@": "postgresql://postgres:" + owner + "@",
    "postgresql+asyncpg://brenna_app:GENERATED@": "postgresql+asyncpg://brenna_app:" + app + "@",
    "JWT_SECRET_KEY=GENERATE_64_HEX_CHARACTERS": "JWT_SECRET_KEY=" + secrets.token_hex(32),
    "ENCRYPTION_MASTER_KEY=GENERATE_64_HEX_CHARACTERS": "ENCRYPTION_MASTER_KEY="
    + secrets.token_hex(32),
}
for old, new in replacements.items():
    text = text.replace(old, new)
path.write_text(text)
path.chmod(0o600)
print("Created .env with local development secrets. Optional provider keys remain blank.")
