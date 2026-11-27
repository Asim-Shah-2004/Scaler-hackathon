import ast
import tokenize
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCAN_DIRS = (ROOT / "src", ROOT / "tests")
FORBIDDEN_MARKERS = ("TO" + "DO", "FIX" + "ME")


def _iter_py_files() -> list[Path]:
    files: list[Path] = []
    for base in SCAN_DIRS:
        if base.exists():
            files.extend(sorted(base.rglob("*.py")))
    return files


def _check_comments_and_markers(path: Path) -> list[str]:
    errors: list[str] = []
    with path.open("rb") as fh:
        for tok in tokenize.tokenize(fh.readline):
            if tok.type == tokenize.COMMENT:
                errors.append(f"{path}:{tok.start[0]} comment forbidden")
    text = path.read_text(encoding="utf-8")
    for marker in FORBIDDEN_MARKERS:
        if marker in text:
            errors.append(f"{path} contains {marker}")
    return errors


def _check_ast_rules(path: Path) -> list[str]:
    errors: list[str] = []
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    for node in ast.walk(tree):
        if (
            isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef))
            and ast.get_docstring(node, clean=False) is not None
        ):
            errors.append(f"{path}:{getattr(node, 'lineno', 1)} docstring forbidden")
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            end = getattr(node, "end_lineno", node.lineno)
            if (end - node.lineno + 1) > 20:
                errors.append(f"{path}:{node.lineno} {node.name} exceeds 20 lines")
    return errors


def test_zero_comments_docstrings_and_size_limits() -> None:
    violations: list[str] = []
    for path in _iter_py_files():
        lines = path.read_text(encoding="utf-8").splitlines()
        if len(lines) > 200:
            violations.append(f"{path} has {len(lines)} lines (>200)")
        violations.extend(_check_comments_and_markers(path))
        violations.extend(_check_ast_rules(path))
    assert not violations, "\n".join(violations)
