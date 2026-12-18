"""Test configuration: run the suite against a throwaway database so real chats/projects are never touched."""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

TEST_DB = ROOT / "storage" / "test_ranah.db"
if TEST_DB.exists():
    TEST_DB.unlink()

# Environment variables take priority over .env in pydantic-settings
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
