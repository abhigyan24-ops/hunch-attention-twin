import os
import sys
from pathlib import Path

# Ensure both engine/ and workspace root are in sys.path
ENGINE_DIR = Path(__file__).resolve().parent
WORKSPACE_DIR = ENGINE_DIR.parent

for p in (str(ENGINE_DIR), str(WORKSPACE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

# Route tests call the API without a token. engine/tests/test_security.py turns this off
# to check the real behaviour. Set before the app module is imported.
os.environ["HUNCH_DEV_NO_AUTH"] = "1"
os.environ["HUNCH_ALLOWED_HOSTS"] = "testserver,vault.example"
