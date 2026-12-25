export function runAttentionSoftmax(
  baseScores: number[][],
  temperature: number,
): number[][] {
  const safeTemp = Math.max(0.05, Math.min(20, Number.isFinite(temperature) ? temperature : 1));
  return baseScores.map((row) => {
    const scaled = row.map((v) => (Number.isFinite(v) ? v / safeTemp : 0));
    const maxVal = Math.max(...scaled);
    const exps = scaled.map((v) => Math.exp(Math.max(-60, Math.min(60, v - maxVal))));
    const sum = exps.reduce((a, b) => a + b, 0) || 1;
    return exps.map((e) => e / sum);
  });
}

export function runConv2d(grid: number[][], kernel: number[][]): number[][] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const kRows = kernel.length;
  const kCols = kernel[0]?.length ?? 0;
  const outRows = Math.max(0, rows - kRows + 1);
  const outCols = Math.max(0, cols - kCols + 1);
  const out: number[][] = [];
  for (let r = 0; r < outRows; r++) {
    const rowOut: number[] = [];
    for (let c = 0; c < outCols; c++) {
      let acc = 0;
      for (let kr = 0; kr < kRows; kr++) {
        for (let kc = 0; kc < kCols; kc++) {
          acc += (grid[r + kr]?.[c + kc] ?? 0) * (kernel[kr]?.[kc] ?? 0);
        }
      }
      rowOut.push(Number.isFinite(acc) ? acc : 0);
    }
    out.push(rowOut);
  }
  return out;
}

export function runCosineSimilarity(vectors: number[][]): number[][] {
  const norms = vectors.map((v) =>
    Math.sqrt(v.reduce((acc, x) => acc + x * x, 0)) || 1,
  );
  return vectors.map((a, i) =>
    vectors.map((b, j) => {
      let dot = 0;
      const len = Math.min(a.length, b.length);
      for (let k = 0; k < len; k++) dot += a[k] * b[k];
      const val = dot / (norms[i] * norms[j]);
      return Math.max(-1, Math.min(1, Number.isFinite(val) ? val : 0));
    }),
  );
}
