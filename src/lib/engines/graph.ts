export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  weight: number;
}

export interface DijkstraStep {
  activeNode: string | null;
  visited: string[];
  distances: Record<string, number>;
  activeEdge?: [string, string];
  note: string;
}

export function runDijkstraSteps(
  nodes: GraphNode[],
  edges: GraphEdge[],
  startId: string,
): DijkstraStep[] {
  const dist: Record<string, number> = {};
  for (const n of nodes) dist[n.id] = n.id === startId ? 0 : Infinity;
  const visited = new Set<string>();
  const steps: DijkstraStep[] = [
    {
      activeNode: startId,
      visited: [],
      distances: { ...dist },
      note: `Start at ${startId} with distance 0.`,
    },
  ];

  while (visited.size < nodes.length) {
    let best: string | null = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      if (!visited.has(n.id) && dist[n.id] < bestDist) {
        bestDist = dist[n.id];
        best = n.id;
      }
    }
    if (!best) break;
    visited.add(best);
    steps.push({
      activeNode: best,
      visited: Array.from(visited),
      distances: { ...dist },
      note: `Lock node ${best} (shortest distance ${bestDist.toFixed(1)}).`,
    });

    for (const e of edges.filter((ed) => ed.from === best)) {
      const candidate = bestDist + e.weight;
      if (candidate < (dist[e.to] ?? Infinity)) {
        dist[e.to] = candidate;
        steps.push({
          activeNode: best,
          visited: Array.from(visited),
          distances: { ...dist },
          activeEdge: [best, e.to],
          note: `Relax ${best} → ${e.to}: new distance ${candidate.toFixed(1)}.`,
        });
      }
    }
  }
  return steps;
}

export interface BfsStep {
  activeNode: string | null;
  visited: string[];
  queue: string[];
  note: string;
}

export function runBfsSteps(
  nodes: GraphNode[],
  edges: GraphEdge[],
  startId: string,
): BfsStep[] {
  const seen = new Set<string>([startId]);
  const queue = [startId];
  const visited: string[] = [];
  const steps: BfsStep[] = [
    { activeNode: startId, visited: [], queue: [...queue], note: `Enqueue ${startId}.` },
  ];
  const valid = new Set(nodes.map((n) => n.id));
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited.push(curr);
    for (const e of edges.filter((ed) => ed.from === curr && valid.has(ed.to))) {
      if (!seen.has(e.to)) {
        seen.add(e.to);
        queue.push(e.to);
      }
    }
    steps.push({
      activeNode: curr,
      visited: [...visited],
      queue: [...queue],
      note: `Visit ${curr}; queue has ${queue.length} node(s).`,
    });
  }
  return steps;
}

export interface PagerankStep {
  iteration: number;
  scores: Record<string, number>;
  note: string;
}

export function runPagerankSteps(
  nodes: GraphNode[],
  edges: GraphEdge[],
  damping = 0.85,
  iterations = 10,
): PagerankStep[] {
  const n = nodes.length || 1;
  const d = Math.max(0.05, Math.min(0.99, damping));
  let scores: Record<string, number> = {};
  for (const node of nodes) scores[node.id] = 1 / n;

  const outCount: Record<string, number> = {};
  for (const node of nodes) {
    outCount[node.id] = edges.filter((e) => e.from === node.id).length;
  }

  const steps: PagerankStep[] = [
    { iteration: 0, scores: { ...scores }, note: `Uniform start (${(1 / n).toFixed(2)} each).` },
  ];

  for (let it = 1; it <= iterations; it++) {
    const next: Record<string, number> = {};
    let danglingMass = 0;
    for (const node of nodes) {
      if (outCount[node.id] === 0) danglingMass += scores[node.id];
    }
    for (const node of nodes) {
      const incoming = edges
        .filter((e) => e.to === node.id)
        .reduce((acc, e) => acc + scores[e.from] / Math.max(1, outCount[e.from]), 0);
      next[node.id] = (1 - d) / n + d * (incoming + danglingMass / n);
    }
    const total = Object.values(next).reduce((a, b) => a + b, 0) || 1;
    for (const k of Object.keys(next)) next[k] /= total;
    scores = next;
    steps.push({
      iteration: it,
      scores: { ...scores },
      note: `Iteration ${it}: rank mass redistributed (damping ${d.toFixed(2)}).`,
    });
  }
  return steps;
}

export interface MarkovStep {
  step: number;
  labels: string[];
  dist: number[];
  note: string;
}

export function runMarkovSteps(
  labels: string[],
  transitionMatrix: number[][],
  initialDist: number[],
  totalSteps = 10,
): MarkovStep[] {
  const n = labels.length;
  let dist = [...initialDist];
  const norm = dist.reduce((a, b) => a + b, 0) || 1;
  dist = dist.map((x) => x / norm);

  const steps: MarkovStep[] = [{ step: 0, labels, dist: [...dist], note: "Initial state distribution." }];
  for (let s = 1; s <= totalSteps; s++) {
    const next = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        next[j] += (dist[i] ?? 0) * (transitionMatrix[i]?.[j] ?? 0);
      }
    }
    const sum = next.reduce((a, b) => a + b, 0) || 1;
    dist = next.map((x) => x / sum);
    steps.push({ step: s, labels, dist: [...dist], note: `After step ${s}.` });
  }
  return steps;
}
