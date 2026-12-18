"""Version and dependency compatibility resolver for Envix.

Statically inspects declared Python/Node versions, dependencies, optional
system dependencies, environment variables, and languages from analysis.json
to spot known incompatible constraints and rank compatible recovery options.
"""

from dataclasses import dataclass
import re
from typing import Any

SUPPORTED_PYTHON_VERSIONS: tuple[str, ...] = ("3.9", "3.10", "3.11", "3.12", "3.13")
SUPPORTED_NODE_VERSIONS: tuple[str, ...] = ("16", "18", "20", "22")
DEFAULT_PYTHON_VERSION = "3.11"
DEFAULT_NODE_VERSION = "20"

_VERSION_TUPLE_RE = re.compile(r"(\d+)(?:\.(\d+))?(?:\.(\d+))?")
_SPEC_CLAUSE_RE = re.compile(r"^(>=|<=|!=|==|~=|>|<|\^|~)?\s*(.+)$")


@dataclass(frozen=True)
class _PackageRule:
    """Declarative rule describing a known dependency or runtime conflict."""

    package: str
    ecosystem: str  # "python" | "node"
    kind: str  # "system_dep" | "python_max" | "python_min" | "node_max" | "deprecated"
    issue: str
    recommended_fix: str
    strategy: str
    package_change: str
    system_packages: tuple[str, ...] = ()
    max_runtime_exclusive: tuple[int, int] | None = None
    min_pkg_version_for_newer_runtime: tuple[int, int, int] | None = None
    max_pkg_version_affected: tuple[int, int, int] | None = None
    requires_system_libs: tuple[str, ...] = ()
    severity: str = "high"


_COMPATIBILITY_RULES: tuple[_PackageRule, ...] = (
    _PackageRule(
        package="psycopg2",
        ecosystem="python",
        kind="system_dep",
        issue="psycopg2 compiles C extensions from source and fails without PostgreSQL headers (libpq-dev / pg_config) and gcc.",
        recommended_fix="Switch to psycopg2-binary in requirements.txt (or install libpq-dev and gcc in the container).",
        strategy="Replace source package with prebuilt wheel (psycopg2-binary)",
        package_change="psycopg2 -> psycopg2-binary",
        system_packages=("libpq-dev", "gcc"),
        requires_system_libs=("libpq", "libpq-dev", "postgresql-dev"),
        severity="high",
    ),
    _PackageRule(
        package="mysqlclient",
        ecosystem="python",
        kind="system_dep",
        issue="mysqlclient requires native MySQL client headers (default-libmysqlclient-dev) and pkg-config to compile.",
        recommended_fix="Switch to pure-Python PyMySQL or install default-libmysqlclient-dev and pkg-config.",
        strategy="Replace native mysqlclient with pure-Python PyMySQL",
        package_change="mysqlclient -> pymysql",
        system_packages=("default-libmysqlclient-dev", "pkg-config", "gcc"),
        requires_system_libs=("libmysqlclient", "default-libmysqlclient-dev", "mariadb-connector-c-dev"),
        severity="high",
    ),
    _PackageRule(
        package="tensorflow",
        ecosystem="python",
        kind="python_max",
        issue="Legacy TensorFlow 1.x (e.g. 1.15.0) only published wheels up to Python 3.7 and cannot install on Python 3.8+.",
        recommended_fix="Upgrade to tensorflow>=2.15.0 (for Python 3.9-3.11) or tensorflow>=2.16.1 (for Python 3.9-3.12).",
        strategy="Upgrade TensorFlow to a Python 3.11-compatible 2.x release",
        package_change="tensorflow -> tensorflow>=2.16.1",
        max_runtime_exclusive=(3, 8),
        max_pkg_version_affected=(2, 0, 0),
        severity="high",
    ),
    _PackageRule(
        package="tensorflow",
        ecosystem="python",
        kind="python_max",
        issue="TensorFlow <2.16 does not publish wheels for Python 3.12+.",
        recommended_fix="Use Python 3.11 or upgrade to tensorflow>=2.16.1.",
        strategy="Pin Python 3.11 or upgrade TensorFlow >=2.16.1",
        package_change="tensorflow -> tensorflow>=2.16.1",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(2, 16, 0),
        severity="high",
    ),
    _PackageRule(
        package="numpy",
        ecosystem="python",
        kind="python_max",
        issue="NumPy <1.26 relies on distutils (removed in Python 3.12+) and fails to build from source on Python 3.12/3.13.",
        recommended_fix="Upgrade to numpy>=1.26.4 (Python 3.12) or numpy>=2.1.0 (Python 3.13), or select Python 3.11.",
        strategy="Upgrade NumPy to wheel-supported release (>=1.26.4 / >=2.1.0)",
        package_change="numpy -> numpy>=1.26.4",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(1, 26, 0),
        severity="high",
    ),
    _PackageRule(
        package="pandas",
        ecosystem="python",
        kind="python_max",
        issue="Pandas <2.1 fails to build on Python 3.12+ due to Cython and removed distutils modules.",
        recommended_fix="Upgrade to pandas>=2.2.0 or run the container with Python 3.11.",
        strategy="Upgrade Pandas to >=2.2.0 for modern Python compatibility",
        package_change="pandas -> pandas>=2.2.0",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(2, 1, 0),
        severity="high",
    ),
    _PackageRule(
        package="pillow",
        ecosystem="python",
        kind="python_max",
        issue="Pillow <10.0 fails to compile on Python 3.12+ and lacks prebuilt wheels for newer Python ABIs.",
        recommended_fix="Upgrade to pillow>=10.2.0 or run with Python 3.11.",
        strategy="Upgrade Pillow to >=10.2.0 with prebuilt wheels",
        package_change="pillow -> pillow>=10.2.0",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(10, 0, 0),
        severity="medium",
    ),
    _PackageRule(
        package="scipy",
        ecosystem="python",
        kind="python_max",
        issue="SciPy <1.11.2 does not provide Python 3.12+ wheels and requires Fortran/C build toolchains.",
        recommended_fix="Upgrade to scipy>=1.12.0 or select Python 3.11.",
        strategy="Upgrade SciPy to >=1.12.0",
        package_change="scipy -> scipy>=1.12.0",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(1, 11, 2),
        severity="high",
    ),
    _PackageRule(
        package="torch",
        ecosystem="python",
        kind="python_max",
        issue="PyTorch <2.2 does not provide official wheels for Python 3.12+.",
        recommended_fix="Upgrade to torch>=2.2.0 or select Python 3.10/3.11.",
        strategy="Upgrade PyTorch to >=2.2.0 or pin Python 3.11",
        package_change="torch -> torch>=2.2.0",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(2, 2, 0),
        severity="high",
    ),
    _PackageRule(
        package="django",
        ecosystem="python",
        kind="python_max",
        issue="Django <3.2 breaks on Python 3.10+ because collections.MutableMapping moved to collections.abc.",
        recommended_fix="Upgrade to Django>=4.2 LTS or target Python 3.9.",
        strategy="Upgrade Django to 4.2 LTS",
        package_change="Django -> Django>=4.2,<5.2",
        max_runtime_exclusive=(3, 10),
        max_pkg_version_affected=(3, 2, 0),
        severity="high",
    ),
    _PackageRule(
        package="pydantic",
        ecosystem="python",
        kind="python_max",
        issue="Pydantic <1.10.13 has ForwardRef._evaluate compatibility issues on Python 3.12+.",
        recommended_fix="Upgrade to pydantic>=2.5.0 (or >=1.10.13 if staying on v1).",
        strategy="Upgrade Pydantic to >=1.10.13 or >=2.5.0",
        package_change="pydantic -> pydantic>=2.5.0",
        max_runtime_exclusive=(3, 12),
        max_pkg_version_affected=(1, 10, 13),
        severity="medium",
    ),
    _PackageRule(
        package="node-sass",
        ecosystem="node",
        kind="deprecated",
        issue="node-sass uses deprecated native C++ bindings (libsass) that fail to compile on Node 18/20/22.",
        recommended_fix="Replace node-sass with pure-JS sass (Dart Sass).",
        strategy="Replace deprecated node-sass with sass",
        package_change="node-sass -> sass",
        max_runtime_exclusive=(18, 0),
        severity="high",
    ),
    _PackageRule(
        package="webpack",
        ecosystem="node",
        kind="node_max",
        issue="Webpack 4 and older can fail on Node 17+ with OpenSSL 3 ERR_OSSL_EVP_UNSUPPORTED.",
        recommended_fix="Upgrade to webpack>=5.88.0 or use Node 16 LTS.",
        strategy="Upgrade Webpack to v5+",
        package_change="webpack -> webpack@^5.88.0",
        max_runtime_exclusive=(17, 0),
        max_pkg_version_affected=(5, 0, 0),
        severity="medium",
    ),
)


def parse_version_tuple(raw: str | None) -> tuple[int, int, int] | None:
    """Parse a version string like '3.11', '==1.15.0', or '^18.2.0' into (major, minor, patch)."""
    if not raw or not isinstance(raw, str):
        return None
    match = _VERSION_TUPLE_RE.search(raw)
    if not match:
        return None
    major = int(match.group(1))
    minor = int(match.group(2) or 0)
    patch = int(match.group(3) or 0)
    return major, minor, patch


def _parse_spec_lower_upper(specifier: str) -> tuple[tuple[int, int, int] | None, tuple[int, int, int] | None, bool]:
    """Extract an approximate pinned/lower/upper version bound from a PEP 440 or semver specifier."""
    cleaned = (specifier or "").strip()
    if not cleaned or cleaned.lower() in {"any", "*", "configured", "latest"}:
        return None, None, False

    pinned: tuple[int, int, int] | None = None
    upper: tuple[int, int, int] | None = None
    lower: tuple[int, int, int] | None = None

    for raw_clause in cleaned.split(","):
        clause = raw_clause.strip()
        if not clause:
            continue
        match = _SPEC_CLAUSE_RE.match(clause)
        if not match:
            continue
        op, ver_str = match.group(1) or "==", match.group(2)
        ver = parse_version_tuple(ver_str)
        if ver is None:
            continue
        if op == "==":
            pinned = ver
            lower = ver
            upper = ver
        elif op in ("<", "<="):
            upper = ver
        elif op in (">", ">=", "^", "~", "~="):
            lower = ver

    return pinned or lower, upper, pinned is not None


def _matches_python_spec(candidate: tuple[int, int], spec_text: str) -> bool:
    """Evaluate common PEP 440 requires-python clauses against a (major, minor) tuple."""
    clauses = [c.strip() for c in spec_text.split(",") if c.strip()]
    if not clauses:
        return True

    for clause in clauses:
        parsed = parse_version_tuple(clause)
        if parsed is None:
            continue
        ver = (parsed[0], parsed[1])
        if clause.startswith(">="):
            if candidate < ver:
                return False
        elif clause.startswith("<="):
            if candidate > ver:
                return False
        elif clause.startswith("!="):
            if candidate == ver:
                return False
        elif clause.startswith("=="):
            if candidate != ver:
                return False
        elif clause.startswith(("~=", "^")):
            if candidate[0] != ver[0] or candidate < ver:
                return False
        elif clause.startswith(">"):
            if candidate <= ver:
                return False
        elif clause.startswith("<"):
            if candidate >= ver:
                return False
        else:
            if candidate != ver:
                return False
    return True


def _normalize_dependencies(raw_deps: Any) -> list[dict[str, str]]:
    """Normalize dependency entries from dicts or raw requirement strings."""
    normalized: list[dict[str, str]] = []
    if not isinstance(raw_deps, list):
        return normalized

    for entry in raw_deps:
        if isinstance(entry, dict):
            name = str(entry.get("name") or "").strip()
            if not name:
                continue
            spec = str(entry.get("specifier") or entry.get("version") or "any").strip()
            source = str(entry.get("source") or "analysis.json").strip()
            ecosystem = str(entry.get("ecosystem") or "").strip().lower()
            if not ecosystem:
                ecosystem = "node" if "package.json" in source.lower() else "python"
            normalized.append(
                {
                    "name": name,
                    "norm_name": name.lower().split("[", 1)[0].replace("_", "-"),
                    "specifier": spec,
                    "source": source,
                    "ecosystem": ecosystem,
                }
            )
        elif isinstance(entry, str) and entry.strip():
            match = re.match(r"^([A-Za-z0-9_@./-]+)\s*(.*)$", entry.strip())
            if match:
                name = match.group(1)
                spec = match.group(2).strip() or "any"
                normalized.append(
                    {
                        "name": name,
                        "norm_name": name.lower().replace("_", "-"),
                        "specifier": spec,
                        "source": "analysis.json",
                        "ecosystem": "python",
                    }
                )
    return normalized


def _resolve_target_python(analysis: dict[str, Any], target_python: str | None) -> tuple[str, str | None, str]:
    """Determine target Python version (major.minor), declared constraint, and evidence source."""
    py_info = analysis.get("python_version")
    declared: str | None = None
    inferred: str | None = None
    source = "default"

    if isinstance(py_info, dict):
        declared = py_info.get("declared")
        inferred = py_info.get("inferred")
        source = py_info.get("source") or py_info.get("status") or "analysis"
    elif isinstance(py_info, str):
        declared = py_info
        source = "analysis"

    if target_python:
        parsed = parse_version_tuple(target_python)
        if parsed:
            return f"{parsed[0]}.{parsed[1]}", declared, "explicit_target"

    if declared:
        for ver in reversed(SUPPORTED_PYTHON_VERSIONS):
            parsed = parse_version_tuple(ver)
            if parsed and _matches_python_spec((parsed[0], parsed[1]), declared):
                if ver == DEFAULT_PYTHON_VERSION:
                    return DEFAULT_PYTHON_VERSION, declared, str(source)
        compatible = [
            v
            for v in SUPPORTED_PYTHON_VERSIONS
            if (p := parse_version_tuple(v)) and _matches_python_spec((p[0], p[1]), declared)
        ]
        if compatible:
            chosen = DEFAULT_PYTHON_VERSION if DEFAULT_PYTHON_VERSION in compatible else compatible[-1]
            return chosen, declared, str(source)
        parsed_decl = parse_version_tuple(declared)
        if parsed_decl:
            return f"{parsed_decl[0]}.{parsed_decl[1]}", declared, str(source)

    if inferred:
        parsed_inf = parse_version_tuple(inferred)
        if parsed_inf:
            return f"{parsed_inf[0]}.{parsed_inf[1]}", declared, str(source)

    return DEFAULT_PYTHON_VERSION, declared, "default"


def _resolve_target_node(analysis: dict[str, Any], target_node: str | None) -> tuple[str | None, str | None]:
    """Determine Node.js version if present in analysis.json."""
    node_info = analysis.get("node_version")
    declared: str | None = None
    if isinstance(node_info, dict):
        declared = node_info.get("declared") or node_info.get("inferred")
    elif isinstance(node_info, str):
        declared = node_info

    raw = target_node or declared
    if raw:
        parsed = parse_version_tuple(raw)
        if parsed:
            return str(parsed[0]), declared
    return None, declared


def _detect_languages(analysis: dict[str, Any], deps: list[dict[str, str]], has_node: bool) -> list[str]:
    """Extract normalized language list from analysis.json."""
    raw_langs = analysis.get("languages")
    langs: list[str] = []
    if isinstance(raw_langs, list):
        langs.extend(str(item).strip() for item in raw_langs if str(item).strip())
    elif isinstance(raw_langs, dict):
        langs.extend(str(k).strip() for k in raw_langs.keys() if str(k).strip())

    if not langs:
        if analysis.get("python_files_count", 0) > 0 or any(d["ecosystem"] == "python" for d in deps):
            langs.append("Python")
        if has_node or any(d["ecosystem"] == "node" for d in deps):
            langs.append("Node.js")
    return langs


def resolve_version_compatibility(
    analysis: dict[str, Any],
    target_python: str | None = None,
    target_node: str | None = None,
) -> dict[str, Any]:
    """Analyze declared runtimes, dependencies, and optional metadata for version conflicts."""
    deps = _normalize_dependencies(analysis.get("dependencies"))
    node_deps = _normalize_dependencies(analysis.get("node_dependencies"))
    for item in node_deps:
        item["ecosystem"] = "node"
    all_deps = deps + node_deps

    system_deps_raw = analysis.get("system_dependencies") or []
    system_deps = {str(s).strip().lower() for s in system_deps_raw if str(s).strip()}

    env_vars_raw = analysis.get("env_vars") or []
    if isinstance(env_vars_raw, dict):
        required_env_vars = [str(k) for k in env_vars_raw.keys()]
    elif isinstance(env_vars_raw, list):
        required_env_vars = [str(v) for v in env_vars_raw if str(v).strip()]
    else:
        required_env_vars = []

    resolved_py, declared_py, py_source = _resolve_target_python(analysis, target_python)
    py_tuple = parse_version_tuple(resolved_py) or (3, 11, 0)
    py_major_minor = (py_tuple[0], py_tuple[1])

    resolved_node, declared_node = _resolve_target_node(analysis, target_node)
    languages = _detect_languages(analysis, all_deps, has_node=bool(resolved_node))
    if resolved_node is None and any(
        lang.lower() in {"node", "node.js", "javascript", "typescript"} for lang in languages
    ):
        resolved_node = DEFAULT_NODE_VERSION
    node_tuple = (int(resolved_node), 0) if resolved_node and resolved_node.isdigit() else None

    conflicts: list[dict[str, Any]] = []
    ranked_options: list[dict[str, Any]] = []
    missing_system_deps: list[str] = []

    # 1. Check declared requires-python against supported container images (3.9 - 3.13)
    if declared_py:
        matching_supported = [
            v
            for v in SUPPORTED_PYTHON_VERSIONS
            if (p := parse_version_tuple(v)) and _matches_python_spec((p[0], p[1]), declared_py)
        ]
        if not matching_supported:
            conflicts.append(
                {
                    "package": "python",
                    "declared_spec": declared_py,
                    "runtime": f"python:{resolved_py}",
                    "severity": "high",
                    "issue": (
                        f"Declared Python constraint '{declared_py}' (from {py_source}) does not match "
                        f"any supported Envix container runtime ({', '.join(SUPPORTED_PYTHON_VERSIONS)})."
                    ),
                    "evidence": f"python_version.declared = '{declared_py}' ({py_source})",
                    "recommended_fix": f"Update requires-python to support Python {DEFAULT_PYTHON_VERSION} or test compatibility on Python 3.9+.",
                }
            )
            ranked_options.append(
                {
                    "rank": 0,
                    "strategy": f"Update declared Python requirement to >={SUPPORTED_PYTHON_VERSIONS[0]} and run on python:{DEFAULT_PYTHON_VERSION}-slim",
                    "target_runtime": f"python:{DEFAULT_PYTHON_VERSION}-slim",
                    "package_changes": [f"requires-python: {declared_py} -> >={SUPPORTED_PYTHON_VERSIONS[0]}"],
                    "system_packages": [],
                    "score": 82,
                    "rationale": "Keeps the project on an actively supported, security-patched Python runtime.",
                    "evidence": [f"Declared '{declared_py}' falls outside supported images {SUPPORTED_PYTHON_VERSIONS}."],
                }
            )

    # 2. Check package-level rules against runtime & system dependencies
    for dep in all_deps:
        norm_name = dep["norm_name"]
        spec = dep["specifier"]
        ecosystem = dep["ecosystem"]
        low_ver, high_ver, is_pinned = _parse_spec_lower_upper(spec)
        check_ver = high_ver or low_ver

        for rule in _COMPATIBILITY_RULES:
            if rule.package != norm_name or rule.ecosystem != ecosystem:
                continue

            triggered = False
            evidence_line = f"{dep['name']} ({spec}) from {dep['source']}"

            if rule.kind == "system_dep":
                if not any(lib in system_deps for lib in rule.requires_system_libs):
                    triggered = True
                    for sys_pkg in rule.system_packages:
                        if sys_pkg not in missing_system_deps:
                            missing_system_deps.append(sys_pkg)
                    evidence_line += " | missing native libs: " + ", ".join(rule.system_packages)

            elif rule.kind == "python_max" and rule.max_runtime_exclusive:
                if py_major_minor >= rule.max_runtime_exclusive:
                    if rule.max_pkg_version_affected is None:
                        triggered = True
                    elif check_ver is not None and check_ver < rule.max_pkg_version_affected:
                        triggered = True
                        evidence_line += f" evaluated against Python {resolved_py}"

            elif rule.kind == "deprecated":
                if node_tuple is None or (rule.max_runtime_exclusive and node_tuple >= rule.max_runtime_exclusive):
                    triggered = True
                    evidence_line += f" evaluated against Node {resolved_node or DEFAULT_NODE_VERSION}"

            elif rule.kind == "node_max" and rule.max_runtime_exclusive and node_tuple:
                if node_tuple >= rule.max_runtime_exclusive:
                    if rule.max_pkg_version_affected is None or (
                        check_ver is not None and check_ver < rule.max_pkg_version_affected
                    ):
                        triggered = True
                        evidence_line += f" evaluated against Node {resolved_node}"

            if not triggered:
                continue

            runtime_label = f"python:{resolved_py}" if ecosystem == "python" else f"node:{resolved_node or DEFAULT_NODE_VERSION}"
            conflicts.append(
                {
                    "package": dep["name"],
                    "declared_spec": spec,
                    "runtime": runtime_label,
                    "severity": rule.severity,
                    "issue": rule.issue,
                    "evidence": evidence_line,
                    "recommended_fix": rule.recommended_fix,
                }
            )

            # Score option higher when it swaps a single dependency without changing the OS image
            base_score = 95 if rule.kind == "system_dep" else (90 if not is_pinned else 85)
            ranked_options.append(
                {
                    "rank": 0,
                    "strategy": rule.strategy,
                    "target_runtime": f"python:{resolved_py}-slim" if ecosystem == "python" else f"node:{resolved_node or DEFAULT_NODE_VERSION}-slim",
                    "package_changes": [rule.package_change],
                    "system_packages": [],
                    "score": base_score,
                    "rationale": rule.recommended_fix,
                    "evidence": [evidence_line],
                }
            )

            if rule.system_packages:
                ranked_options.append(
                    {
                        "rank": 0,
                        "strategy": f"Install native OS packages ({', '.join(rule.system_packages)}) for {dep['name']}",
                        "target_runtime": f"python:{resolved_py}-slim",
                        "package_changes": [],
                        "system_packages": list(rule.system_packages),
                        "score": 74,
                        "rationale": f"Keeps {dep['name']} unchanged but requires OS-level apt packages during image build.",
                        "evidence": [evidence_line],
                    }
                )
            elif rule.kind == "python_max" and rule.max_runtime_exclusive:
                max_ex = rule.max_runtime_exclusive
                fallback_py = next(
                    (
                        v
                        for v in reversed(SUPPORTED_PYTHON_VERSIONS)
                        if (p := parse_version_tuple(v)) and (p[0], p[1]) < max_ex
                    ),
                    None,
                )
                if fallback_py:
                    ranked_options.append(
                        {
                            "rank": 0,
                            "strategy": f"Switch Docker base image to python:{fallback_py}-slim for {dep['name']}",
                            "target_runtime": f"python:{fallback_py}-slim",
                            "package_changes": [],
                            "system_packages": [],
                            "score": 80,
                            "rationale": f"Preserves existing {dep['name']} pin by selecting an older compatible Python {fallback_py} container.",
                            "evidence": [evidence_line],
                        }
                    )

    # Deduplicate and sort ranked options descending by score
    seen_strategies: set[str] = set()
    unique_options: list[dict[str, Any]] = []
    for opt in sorted(ranked_options, key=lambda item: item["score"], reverse=True):
        if opt["strategy"] not in seen_strategies:
            seen_strategies.add(opt["strategy"])
            opt["rank"] = len(unique_options) + 1
            unique_options.append(opt)

    if not unique_options:
        unique_options.append(
            {
                "rank": 1,
                "strategy": f"Keep current dependencies on python:{resolved_py}-slim",
                "target_runtime": f"python:{resolved_py}-slim",
                "package_changes": [],
                "system_packages": [],
                "score": 100,
                "rationale": "No known Python/Node or native build conflicts detected in static analysis.",
                "evidence": [f"Evaluated {len(all_deps)} declared dependencies against Python {resolved_py}."],
            }
        )

    compatible = len(conflicts) == 0
    summary = (
        f"No version conflicts detected for Python {resolved_py}."
        if compatible
        else f"Detected {len(conflicts)} compatibility issue(s) affecting {len(all_deps)} analyzed dependency/dependencies."
    )

    return {
        "compatible": compatible,
        "detected_python": declared_py or resolved_py,
        "recommended_python": resolved_py,
        "detected_node": declared_node or resolved_node,
        "recommended_node": resolved_node,
        "languages": languages,
        "conflicts": conflicts,
        "ranked_options": unique_options,
        "missing_system_dependencies": missing_system_deps,
        "required_env_vars": required_env_vars,
        "summary": summary,
    }
