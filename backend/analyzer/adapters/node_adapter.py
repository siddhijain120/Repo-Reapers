"""Read Node manifests and source hints without running npm scripts."""
import json
from pathlib import Path
import re

from . import Scan

LOCKS = {"package-lock.json": "npm", "yarn.lock": "yarn", "pnpm-lock.yaml": "pnpm"}


def analyze(scan: Scan) -> None:
    versions, locks, scripts = [], [], []
    scan.result.update(node_versions=versions, lockfiles=locks, npm_scripts=scripts)
    for path in scan.paths:
        file = Path(path)
        base = file.name.lower()
        if base in LOCKS or base in {"package.json", ".nvmrc"}:
            scan.result["detected_config_files"].append(path)
            scan.add("languages", "javascript", path)
        if base in LOCKS:
            locks.append({"source": path, "manager": LOCKS[base]})
        elif base == ".nvmrc":
            version = scan.read(path).strip()
            if re.fullmatch(r"[\w./*-]{1,80}", version):
                versions.append({"source": path, "declared": version})
        elif base == "package.json":
            try:
                package = json.loads(scan.read(path))
            except (ValueError, RecursionError):
                package = None
            if not isinstance(package, dict):
                scan.warnings.append(f"Could not parse {path}.")
                continue
            engines = package.get("engines")
            if isinstance(engines, dict) and isinstance(engines.get("node"), str):
                versions.append({"source": path, "declared": engines["node"]})
            for group in ("dependencies", "devDependencies", "peerDependencies"):
                deps = package.get(group)
                if isinstance(deps, dict):
                    for name in deps:
                        scan.service(name, path)
                        if name in {"react", "vite", "express", "next"}:
                            scan.add("frameworks", name, path)
            commands = package.get("scripts")
            if isinstance(commands, dict):
                for name, command in commands.items():
                    if isinstance(command, str):
                        # Keep script names only. Commands may contain credentials.
                        scripts.append({"name": name, "source": path})
                        scan.ports(command, path)
        elif file.suffix.lower() in {".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"}:
            language = "typescript" if file.suffix.lower().endswith(("ts", "tsx")) else "javascript"
            scan.add("languages", language, path)
            text = scan.read(path)
            scan.ports(text, path)
            for key in re.findall(r"\bprocess\.env\.([A-Za-z_]\w*)", text):
                scan.variable(key, path)
