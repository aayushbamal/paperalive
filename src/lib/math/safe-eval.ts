import { all, create, type MathNode } from "mathjs";

const safeMath = create(all, {});
// Capture parser before overriding `parse` inside the expression evaluation namespace.
const internalParse = safeMath.parse.bind(safeMath);

// Disable mutating/meta functions (defense-in-depth alongside AST allowlist & mathjs >= 15.2.0)
safeMath.import(
  {
    import: () => {
      throw new Error("Function import is disabled");
    },
    createUnit: () => {
      throw new Error("Function createUnit is disabled");
    },
    evaluate: () => {
      throw new Error("Function evaluate is disabled");
    },
    parse: () => {
      throw new Error("Function parse is disabled");
    },
    simplify: () => {
      throw new Error("Function simplify is disabled");
    },
    derivative: () => {
      throw new Error("Function derivative is disabled");
    },
    sigmoid: (x: number) => 1 / (1 + Math.exp(-x)),
  },
  { override: true },
);

const ALLOWED_FUNCTIONS = new Set([
  "abs",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "exp",
  "log",
  "log10",
  "sqrt",
  "pow",
  "min",
  "max",
  "tanh",
  "sinh",
  "cosh",
  "sigmoid",
  "floor",
  "ceil",
  "round",
  "sign",
]);

const ALLOWED_CONSTANTS = new Set(["pi", "e", "true", "false"]);
const ALLOWED_OPS = new Set([
  "+",
  "-",
  "*",
  "/",
  "^",
  "%",
  "<",
  "<=",
  ">",
  ">=",
  "==",
  "!=",
  "and",
  "or",
  "not",
]);

const MAX_EXPR_LENGTH = 240;
const MAX_AST_DEPTH = 16;
const MAX_AST_NODES = 80;

function checkNode(
  node: MathNode,
  allowedSymbols: Set<string>,
  depth: number,
  counter: { count: number },
): string | null {
  counter.count += 1;
  if (counter.count > MAX_AST_NODES) return "Expression exceeds node limit";
  if (depth > MAX_AST_DEPTH) return "Expression exceeds depth limit";

  const type = node.type;
  if (type === "ConstantNode") return null;

  if (type === "SymbolNode") {
    const name = (node as unknown as { name: string }).name;
    if (name === "constructor" || name === "prototype" || name === "__proto__") {
      return `Forbidden symbol: ${name}`;
    }
    if (ALLOWED_CONSTANTS.has(name) || allowedSymbols.has(name)) return null;
    return `Undeclared symbol: ${name}`;
  }

  if (type === "ParenthesisNode") {
    const content = (node as unknown as { content: MathNode }).content;
    return checkNode(content, allowedSymbols, depth + 1, counter);
  }

  if (type === "OperatorNode") {
    const op = (node as unknown as { op: string; args: MathNode[] }).op;
    if (!ALLOWED_OPS.has(op)) return `Disallowed operator: ${op}`;
    const args = (node as unknown as { args: MathNode[] }).args;
    for (const arg of args) {
      const err = checkNode(arg, allowedSymbols, depth + 1, counter);
      if (err) return err;
    }
    return null;
  }

  if (type === "FunctionNode") {
    const fnNode = node as unknown as { fn: MathNode; args: MathNode[] };
    if (fnNode.fn.type !== "SymbolNode") return "Dynamic function calls are forbidden";
    const fnName = (fnNode.fn as unknown as { name: string }).name;
    if (!ALLOWED_FUNCTIONS.has(fnName)) return `Disallowed function: ${fnName}`;
    for (const arg of fnNode.args) {
      const err = checkNode(arg, allowedSymbols, depth + 1, counter);
      if (err) return err;
    }
    return null;
  }

  if (type === "ConditionalNode") {
    const cn = node as unknown as {
      condition: MathNode;
      trueExpr: MathNode;
      falseExpr: MathNode;
    };
    return (
      checkNode(cn.condition, allowedSymbols, depth + 1, counter) ||
      checkNode(cn.trueExpr, allowedSymbols, depth + 1, counter) ||
      checkNode(cn.falseExpr, allowedSymbols, depth + 1, counter)
    );
  }

  return `Disallowed AST node: ${type}`;
}

export function validateExpression(
  expr: string,
  allowedSymbols: string[],
): { ok: true } | { ok: false; reason: string } {
  const trimmed = expr.trim();
  if (!trimmed) return { ok: false, reason: "Empty expression" };
  if (trimmed.length > MAX_EXPR_LENGTH) {
    return { ok: false, reason: `Expression exceeds ${MAX_EXPR_LENGTH} chars` };
  }
  try {
    const ast = internalParse(trimmed);
    const err = checkNode(ast, new Set(allowedSymbols), 0, { count: 0 });
    if (err) return { ok: false, reason: err };
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "Invalid expression" };
  }
}

export function safeEvalNumber(
  expr: string,
  scope: Record<string, number>,
): number | null {
  const check = validateExpression(expr, Object.keys(scope));
  if (!check.ok) return null;
  try {
    const compiled = internalParse(expr.trim()).compile();
    const result = compiled.evaluate({ ...scope });
    if (typeof result !== "number" || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

export function safeEvalBoolean(
  expr: string,
  scope: Record<string, number>,
): boolean {
  const check = validateExpression(expr, Object.keys(scope));
  if (!check.ok) return false;
  try {
    const compiled = internalParse(expr.trim()).compile();
    const result = compiled.evaluate({ ...scope });
    return Boolean(result);
  } catch {
    return false;
  }
}
