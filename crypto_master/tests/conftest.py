import os

os.environ.setdefault("JWT_SECRET_KEY", "a" * 64)
os.environ.setdefault("ENCRYPTION_MASTER_KEY", "b" * 64)
