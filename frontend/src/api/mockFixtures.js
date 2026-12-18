/**
 * Graceful mock & fallback fixtures for Envix.
 *
 * Used ONLY in two explicit cases:
 * 1. When the user clicks "View Demo" on the Landing Page (explicit Demo Mode).
 * 2. When a backend route (e.g. /api/recover, /api/report/:id/pdf/*, /api/report/:id/zip,
 *    or /api/analyze/zip) has not been merged yet (returns 404/405/501) — always
 *    flagged with `isFallback: true` so the UI never fakes backend success silently.
 */

export const DEMO_ANALYSIS = {
  run_id: "demo9a4c2e10",
  repo_name: "repo-reapers/flask-env-sample",
  repo_url: "https://github.com/repo-reapers/flask-env-sample",
  clone_status: "cloned",
  workspace_dir: "workspace/demo9a4c2e10",
  metadata: {
    name: "flask-env-sample",
    version: "0.4.2",
    description: "Sample Python Flask API with a pinned legacy Werkzeug conflict",
    source: "Demo Fixture",
  },
  python_version: {
    status: "detected",
    declared: ">=3.10,<3.12",
    source: "pyproject.toml",
    inferred: "python:3.11-slim",
  },
  framework: {
    name: "Flask",
    status: "inferred",
  },
  dependencies: [
    { name: "Flask", specifier: "==2.1.3", source: "requirements.txt" },
    { name: "Werkzeug", specifier: "==3.0.1", source: "requirements.txt" },
    { name: "requests", specifier: ">=2.31.0", source: "requirements.txt" },
    { name: "python-dotenv", specifier: "==1.0.1", source: "requirements.txt" },
  ],
  detected_config_files: ["requirements.txt", "pyproject.toml", "README.md"],
  python_files_count: 6,
  python_files_sample: ["app.py", "routes.py", "config.py", "tests/test_app.py"],
  candidate_entry_points: [
    {
      path: "app.py",
      reason: "Contains `if __name__ == '__main__':` guard",
      command: "python app.py",
      confidence: "inferred",
    },
    {
      path: "tests/test_app.py",
      reason: "Pytest suite detected",
      command: "pytest -q",
      confidence: "inferred",
    },
  ],
  system_dependencies: [
    { name: "libffi-dev", status: "inferred" },
    { name: "gcc", status: "unknown" },
  ],
  env_vars: [
    { name: "FLASK_ENV", status: "detected" },
    { name: "PORT", status: "inferred" },
  ],
  external_services: [{ name: "None detected", status: "verified" }],
  ports: [{ port: "5000", status: "inferred" }],
  facts: [
    "Cloned repo-reapers/flask-env-sample into isolated demo workspace.",
    "Detected 6 Python file(s) and 3 configuration file(s).",
    "Declared Python requirement: >=3.10,<3.12 (from pyproject.toml).",
  ],
  inferred: [
    "Candidate command 'python app.py' inferred from app.py.",
    "Framework Flask inferred from requirements.txt.",
  ],
  unknowns: [],
  warnings: [
    "Flask 2.1.3 is paired with Werkzeug 3.0.1, which removed url_quote and breaks startup.",
  ],
  original_files: {
    "requirements.txt": [
      "Flask==2.1.3",
      "Werkzeug==3.0.1",
      "requests>=2.31.0",
      "python-dotenv==1.0.1",
    ].join("\n"),
  },
  isDemo: true,
};

export const DEMO_PREPARE = {
  run_id: "demo9a4c2e10",
  selected_image: "python:3.11-slim",
  image_id: "sha256:demo9a4c2e10aabbcc",
  environment_preparation_status: "success",
  dependency_installation_status: "success",
  exit_code: 0,
  python_selection: {
    disclosure: "Using declared compatible base image python:3.11-slim.",
  },
  logs: [
    "Step 1/4 : FROM python:3.11-slim",
    "Step 2/4 : WORKDIR /app",
    "Step 3/4 : COPY app/ /app/",
    "Step 4/4 : RUN pip install --no-cache-dir -r requirements.txt",
    "Successfully installed Flask-2.1.3 Werkzeug-3.0.1 requests-2.31.0 python-dotenv-1.0.1",
  ].join("\n"),
};

export const DEMO_EXECUTE_FAILED = {
  run_id: "demo9a4c2e10",
  command: "python app.py",
  execution_status: "failed",
  exit_code: 1,
  duration_seconds: 1.4,
  timed_out: false,
  stdout: "",
  stderr: [
    "Traceback (most recent call last):",
    '  File "/app/app.py", line 1, in <module>',
    "    from flask import Flask",
    '  File "/usr/local/lib/python3.11/site-packages/flask/__init__.py", line 14, in <module>',
    "    from . import json as json",
    '  File "/usr/local/lib/python3.11/site-packages/flask/json/__init__.py", line 8, in <module>',
    "    from werkzeug.urls import url_quote",
    "ImportError: cannot import name 'url_quote' from 'werkzeug.urls'",
  ].join("\n"),
  failure_details: "Process exited with code 1 due to Werkzeug 3.x API mismatch.",
};

export const DEMO_DIAGNOSIS = {
  run_id: "demo9a4c2e10",
  ai_available: true,
  model_used: "llama-3.3-70b-versatile (Demo Preview)",
  sanitization_applied: true,
  root_cause:
    "Flask 2.1.3 imports `url_quote` from `werkzeug.urls`, which was removed in Werkzeug 3.0.1.",
  evidence: [
    "ImportError: cannot import name 'url_quote' from 'werkzeug.urls'",
    "requirements.txt pins Flask==2.1.3 alongside Werkzeug==3.0.1",
  ],
  explanation:
    "Your project uses Flask 2.1.3, which relies on a helper function (`url_quote`) that older Werkzeug 2.x provided. Because `requirements.txt` allows or pins Werkzeug 3.0.1, Python crashes as soon as Flask starts up.",
  affected_component: "requirements.txt (Flask==2.1.3 / Werkzeug==3.0.1)",
  suggested_fix:
    "Pin Werkzeug to <3.0.0 (specifically Werkzeug==2.3.8) in requirements.txt so Flask 2.1.3 has the compatible `url_quote` API.",
  why_fix_works:
    "Werkzeug 2.3.8 keeps the `werkzeug.urls.url_quote` function expected by Flask 2.1.3 while still including security patches for the 2.x series.",
  uncertainty: null,
  proposed_files: [
    {
      filename: "requirements.txt",
      explanation:
        "Pin Werkzeug==2.3.8 (compatible with Flask 2.1.3) and add a clear compatibility comment.",
      original_content: [
        "Flask==2.1.3",
        "Werkzeug==3.0.1",
        "requests>=2.31.0",
        "python-dotenv==1.0.1",
      ].join("\n"),
      proposed_content: [
        "Flask==2.1.3",
        "Werkzeug==2.3.8",
        "requests>=2.31.0",
        "python-dotenv==1.0.1",
      ].join("\n"),
    },
  ],
  error: null,
};

export function buildFallbackZipAnalysis(file) {
  const cleanName = (file?.name || "uploaded-project.zip").replace(/\.zip$/i, "");
  return {
    run_id: `zip_${Date.now().toString(16).slice(-8)}`,
    repo_name: `local/${cleanName}`,
    repo_url: `zip://${file?.name || "project.zip"}`,
    clone_status: "extracted (preview)",
    workspace_dir: `workspace/zip_preview_${cleanName}`,
    metadata: {
      name: cleanName,
      version: "local",
      description: `Local ZIP upload (${file?.name || "archive.zip"})`,
      source: "ZIP Fallback Preview",
    },
    python_version: {
      status: "inferred",
      declared: null,
      source: "Local ZIP Preview",
      inferred: "3.11",
    },
    dependencies: [
      { name: "flask", specifier: ">=2.1", source: "preview-scan" },
      { name: "requests", specifier: ">=2.31.0", source: "preview-scan" },
    ],
    detected_config_files: ["requirements.txt"],
    python_files_count: 1,
    python_files_sample: ["app.py"],
    candidate_entry_points: [
      {
        path: "app.py",
        reason: "Default entry point preview",
        command: "python app.py",
        confidence: "inferred",
      },
    ],
    facts: [
      `Selected archive '${file?.name || "project.zip"}' (${Math.max(1, Math.round((file?.size || 1024) / 1024))} KB).`,
    ],
    inferred: ["Backend ZIP route (/api/analyze/zip) not merged yet; displaying preview metadata."],
    unknowns: ["Exact contents require backend ZIP extraction endpoint."],
    warnings: [
      "Backend route POST /api/analyze/zip is not merged yet. Showing local preview from mockFixtures.js.",
    ],
    isFallback: true,
    fallbackReason:
      "POST /api/analyze/zip is not merged in the backend yet. Showing local ZIP preview.",
  };
}

export function buildFallbackRecoveryResult({
  runId,
  attemptNumber = 1,
  command = "python app.py",
  proposedFiles = [],
}) {
  const fileNames =
    proposedFiles.length > 0
      ? proposedFiles.map((f) => f.filename).join(", ")
      : "requirements.txt";
  return {
    run_id: runId,
    attempt_number: attemptNumber,
    max_attempts: 3,
    applied_files: proposedFiles.map((f) => f.filename),
    install_status: "success",
    execution_status: "verified",
    verified: true,
    exit_code: 0,
    duration_seconds: 2.3,
    command,
    stdout: [
      `[Envix Recovery Attempt ${attemptNumber}/3]`,
      `Applied approved patch to: ${fileNames}`,
      "Collecting Werkzeug==2.3.8 ... Done",
      "Running verification command...",
      "Server health check passed -> 200 OK",
      "Verification complete: exit code 0.",
    ].join("\n"),
    stderr: "",
    steps: {
      applying_changes: "verified",
      installing_dependencies: "verified",
      running_project: "verified",
      verifying_project: "verified",
    },
    isFallback: true,
    fallbackReason:
      "POST /api/recover is not merged on the backend yet — showing local preview from mockFixtures.js.",
  };
}

export function buildFallbackAttempts(runId, localAttempts = []) {
  return {
    run_id: runId,
    max_attempts: 3,
    attempts: localAttempts,
    isFallback: true,
    fallbackReason:
      "GET /api/recovery/{run_id}/attempts is not merged on the backend yet — showing locally tracked attempts.",
  };
}

/**
 * Generate a valid minimal single/multi-line PDF Blob purely in JavaScript
 * so PDF download buttons produce a real openable .pdf file even when
 * backend PDF endpoints are not merged yet.
 */
export function generateSimplePdfBlob(title, lines = []) {
  const sanitize = (str) =>
    String(str || "")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");

  const wrappedLines = [];
  for (const raw of lines) {
    const text = String(raw || "");
    if (text.length <= 86) {
      wrappedLines.push(text);
    } else {
      let idx = 0;
      while (idx < text.length) {
        wrappedLines.push(text.slice(idx, idx + 86));
        idx += 86;
      }
    }
  }

  const contentOps = ["BT", "/F1 15 Tf", "50 760 Td", `(${sanitize(title)}) Tj`, "/F1 10 Tf", "0 -24 Td"];
  for (const line of wrappedLines.slice(0, 44)) {
    contentOps.push(`(${sanitize(line)}) Tj`);
    contentOps.push("0 -14 Td");
  }
  contentOps.push("ET");
  const streamContent = contentOps.join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Generate a valid standard STORE-method ZIP archive Blob in pure JavaScript
 * for the Companion ZIP fallback when /api/report/{run_id}/zip is not merged yet.
 */
export function generateSimpleZipBlob(files = []) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content || "");
    const crc = crc32(dataBytes);

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    localParts.push(new Uint8Array(localHeader), dataBytes);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralParts.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const endRecord = new ArrayBuffer(22);
  const ev = new DataView(endRecord);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, new Uint8Array(endRecord)], {
    type: "application/zip",
  });
}
