"""Every package the engine ships with must be one the code really imports.

An unused package still adds size and its own security advisories.
"""
import re
from pathlib import Path

ENGINE = Path(__file__).resolve().parents[1]
# Used to build or test, never shipped inside the engine.
NOT_SHIPPED = {"pytest", "requests", "httpx", "pyinstaller"}
IMPORT_NAMES = {"scikit-learn": "sklearn"}


def _imported_modules() -> set:
    found = set()
    for path in [ENGINE / "run_engine.py", *(ENGINE / "twin").rglob("*.py"), *(ENGINE / "synth").rglob("*.py")]:
        for match in re.finditer(r"^\s*(?:from|import)\s+(\w+)", path.read_text(encoding="utf-8"), re.M):
            found.add(match.group(1))
    return found


def test_every_shipped_requirement_is_imported():
    imported = _imported_modules()
    for name in ("requirements.txt", "requirements.lock.txt"):
        packages = re.findall(r"^([A-Za-z][\w.-]*)\s*(?:==|>=)", (ENGINE / name).read_text(encoding="utf-8"), re.M)
        unused = [p for p in packages if p not in NOT_SHIPPED and IMPORT_NAMES.get(p, p) not in imported]
        assert unused == [], f"{name} lists packages the engine never imports"
