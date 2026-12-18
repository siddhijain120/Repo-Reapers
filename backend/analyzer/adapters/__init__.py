"""Each adapter implements analyze(scan) and adds findings to the same scan."""
from dataclasses import dataclass, field
from pathlib import Path
import re
from typing import Callable

from app.models.environment import EnvironmentMetadata, Evidence

SKIP = {".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build"}
SERVICES = {
    "postgres": ("postgres", "psycopg", "asyncpg", "pg_", "pg"),
    "redis": ("redis",),
    "mysql": ("mysql",),
    "mongodb": ("mongo",),
}


@dataclass
class Scan:
    root: Path
    paths: list[str]
    run_id: str
    name: str
    warnings: list[str]
    read_path: Callable[[Path], str | None]
    result: dict = field(default_factory=dict)
    findings: dict = field(default_factory=dict)

    def read(self, path):
        return self.read_path(self.root / path) or ""

    def add(self, group, name, source, status="detected"):
        items = self.findings.setdefault(group, {})
        if name not in items or (items[name].status == "inferred" and status == "detected"):
            items[name] = Evidence(name=name, source=source, status=status)

    def service(self, clue, path):
        clue = clue.lower()
        for service, tokens in SERVICES.items():
            if any(token == clue or (token != "pg" and token in clue) for token in tokens):
                self.add("external_services", service, path, "inferred")

    def variable(self, name, path):
        self.add("env_vars", name, path)
        self.service(name, path)

    def ports(self, text, path):
        for value in re.findall(
            r"(?:\bport\s*[:=]|--port[= ]|-p |\.listen\(|\bPORT\s*\|\||localhost:|127\.0\.0\.1:)\s*(\d{1,5})\b",
            text, re.I,
        ):
            if 0 < int(value) <= 65535:
                self.add("ports", int(value), path)

    def context(self):
        for path in self.paths:
            base = Path(path).name.lower()
            if base in {".env", ".env.example"}:
                for line in self.read(path).splitlines():
                    match = re.match(r"\s*(?:export\s+)?([A-Za-z_]\w*)\s*=", line)
                    if match:
                        self.variable(match[1], path)
            elif base == "dockerfile":
                text = self.read(path).replace("\\\n", " ")
                for packages in re.findall(r"\bapt-get\s+(?:-\S+\s+)*install\s+([^;&|#\n]+)", text):
                    for package in packages.split():
                        name = package.split("=")[0]
                        if re.fullmatch(r"[a-z0-9][a-z0-9+.-]*", name):
                            self.add("system_dependencies", name, path)
                for line in re.findall(r"(?im)^\s*EXPOSE[ \t]+([^#\n]+)", text):
                    for port in re.findall(r"\b\d{1,5}\b", line):
                        if 0 < int(port) <= 65535:
                            self.add("ports", int(port), path)

        evidence = {key: list(items.values()) for key, items in self.findings.items()}
        names = {key: sorted(items) for key, items in self.findings.items()}
        return EnvironmentMetadata(evidence=evidence, **names).model_dump()
