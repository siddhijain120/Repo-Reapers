/**
 * Compute a simple line-by-line diff between originalText and proposedText.
 * Returns { lines: [{ type: 'same' | 'add' | 'del', text, oldLine, newLine }], added, removed }.
 */
export function computeLineDiff(originalText = "", proposedText = "") {
  const oldLines = originalText ? originalText.split(/\r?\n/) : [];
  const newLines = proposedText ? proposedText.split(/\r?\n/) : [];

  const n = oldLines.length;
  const m = newLines.length;

  // Guard for very large files
  if (n * m > 40000) {
    const lines = [
      ...oldLines.map((text, idx) => ({
        type: "del",
        text,
        oldLine: idx + 1,
        newLine: null,
      })),
      ...newLines.map((text, idx) => ({
        type: "add",
        text,
        oldLine: null,
        newLine: idx + 1,
      })),
    ];
    return { lines, added: newLines.length, removed: oldLines.length };
  }

  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;

  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      lines.push({
        type: "same",
        text: oldLines[i],
        oldLine: i + 1,
        newLine: j + 1,
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({
        type: "del",
        text: oldLines[i],
        oldLine: i + 1,
        newLine: null,
      });
      removed += 1;
      i += 1;
    } else {
      lines.push({
        type: "add",
        text: newLines[j],
        oldLine: null,
        newLine: j + 1,
      });
      added += 1;
      j += 1;
    }
  }

  while (i < n) {
    lines.push({
      type: "del",
      text: oldLines[i],
      oldLine: i + 1,
      newLine: null,
    });
    removed += 1;
    i += 1;
  }

  while (j < m) {
    lines.push({
      type: "add",
      text: newLines[j],
      oldLine: null,
      newLine: j + 1,
    });
    added += 1;
    j += 1;
  }

  return { lines, added, removed };
}
