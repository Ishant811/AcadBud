"""Inventory mounted HTTP handlers without importing the app or connecting to DB.

Run from backend: python -m scripts.audit_route_inventory --output PATH
Dependencies are the declarations, not a proof of effective authorization. The
companion security review documents the helper checks and behavioral evidence.
"""
import argparse
import ast
import json
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
METHODS = {"get", "post", "put", "patch", "delete", "head", "options"}


def _symbol(node):
    return ast.unparse(node)


def _routes(path, symbols):
    tree = ast.parse(path.read_text(encoding="utf-8-sig"))
    prefixes = {"app": ""}
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Call) and _symbol(node.value.func) == "APIRouter":
            prefix = next((ast.literal_eval(k.value) for k in node.value.keywords if k.arg == "prefix"), "")
            for target in node.targets:
                prefixes[_symbol(target)] = prefix
    result = []
    for node in tree.body:
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        for decorator in node.decorator_list:
            if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
                continue
            owner = _symbol(decorator.func.value)
            method = decorator.func.attr
            if owner not in symbols or method not in METHODS:
                continue
            dependencies = sorted({
                _symbol(call.args[0]) for call in ast.walk(node.args)
                if isinstance(call, ast.Call) and _symbol(call.func) == "Depends" and call.args
            })
            result.append({"method": method.upper(), "path": prefixes[owner] + ast.literal_eval(decorator.args[0]),
                           "source": path.relative_to(BACKEND.parent).as_posix(), "line": node.lineno,
                           "handler": node.name, "dependencies": dependencies})
    return result


def inventory():
    main = BACKEND / "app/main.py"
    tree = ast.parse(main.read_text(encoding="utf-8-sig"))
    mounted = {}
    for node in tree.body:
        if not isinstance(node, ast.Expr) or not isinstance(node.value, ast.Call):
            continue
        call = node.value
        if _symbol(call.func) != "app.include_router":
            continue
        module, symbol = _symbol(call.args[0]).split(".")
        mounted.setdefault(module, set()).add(symbol)
    routes = _routes(main, {"app"})
    for module, symbols in mounted.items():
        routes.extend(_routes(BACKEND / "app/routers" / f"{module}.py", symbols))
    routes.sort(key=lambda row: (row["path"], row["method"]))
    keys = {(row["method"], row["path"]) for row in routes}
    if len(keys) != len(routes):
        raise RuntimeError("Duplicate mounted route")
    return {"http_handler_count": len(routes), "routes": routes,
            "excluded": ["framework docs (disabled in production)", "conditional local /uploads static mount"],
            "limitations": "Declared dependencies only; consult docs/devs.md for authorization policy and verification."}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = inventory()
    rendered = json.dumps(report, indent=2) + "\n"
    if args.output:
        args.output.write_text(rendered, encoding="utf-8")
    else:
        print(rendered, end="")
    print(f"Inventoried {report['http_handler_count']} mounted HTTP handlers.")
