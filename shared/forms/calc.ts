// A tiny, safe formula language for calculated variables and quiz scores. No eval, no globals:
// formulas can only read the names the form gives them and call the functions listed below.
//
//   price * quantity + 5          if(age >= 18, "adult", "minor")
//   round(avg(q1, q2, q3), 1)     concat(first_name, " ", last_name)
//
// Names are field refs, other variables' names, and `score`. Strings use "double" or 'single' quotes.

export type CalcValue = number | string | boolean | CalcValue[] | null;

type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "bool"; v: boolean }
  | { k: "name"; v: string }
  | { k: "unary"; op: string; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node }
  | { k: "call"; fn: string; args: Node[] };

type Tok = { t: "num" | "str" | "name" | "op" | "("  | ")" | ","; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new Error(`Bad number at ${i}`);
      out.push({ t: "num", v: m[0] });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < src.length) {
          s += src[j + 1];
          j += 2;
        } else s += src[j++];
      }
      if (j >= src.length) throw new Error("Unclosed quote");
      out.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i))!;
      out.push({ t: "name", v: m[0] });
      i += m[0].length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "&&", "||"].includes(two)) {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("+-*/%^<>!".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "=") {
      out.push({ t: "op", v: "==" });
      i++;
      continue;
    }
    if (c === "(" || c === ")" || c === ",") {
      out.push({ t: c, v: c });
      i++;
      continue;
    }
    throw new Error(`Unexpected "${c}"`);
  }
  return out;
}

const PREC: Record<string, number> = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6, "^": 7 };

function parse(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];

  function primary(): Node {
    const t = next();
    if (!t) throw new Error("Formula ends too early");
    if (t.t === "num") return { k: "num", v: Number(t.v) };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "op" && (t.v === "-" || t.v === "!")) return { k: "unary", op: t.v, a: unary() };
    if (t.t === "(") {
      const e = expr(0);
      if (next()?.t !== ")") throw new Error("Missing )");
      return e;
    }
    if (t.t === "name") {
      const lower = t.v.toLowerCase();
      if (lower === "true" || lower === "false") return { k: "bool", v: lower === "true" };
      if (peek()?.t === "(") {
        next();
        const args: Node[] = [];
        if (peek()?.t !== ")") {
          for (;;) {
            args.push(expr(0));
            if (peek()?.t === ",") next();
            else break;
          }
        }
        if (next()?.t !== ")") throw new Error(`Missing ) after ${t.v}(`);
        if (!(lower in FNS)) throw new Error(`Unknown function ${t.v}`);
        return { k: "call", fn: lower, args };
      }
      return { k: "name", v: t.v };
    }
    throw new Error(`Unexpected "${t.v}"`);
  }
  function unary(): Node {
    return primary();
  }
  function expr(min: number): Node {
    let left = unary();
    for (;;) {
      const t = peek();
      if (!t || t.t !== "op" || !(t.v in PREC) || PREC[t.v]! < min) break;
      next();
      // ^ is right-associative; everything else left.
      const right = expr(t.v === "^" ? PREC[t.v]! : PREC[t.v]! + 1);
      left = { k: "bin", op: t.v, a: left, b: right };
    }
    return left;
  }
  const root = expr(0);
  if (p < toks.length) throw new Error(`Unexpected "${toks[p]!.v}"`);
  return root;
}

const num = (v: CalcValue): number => {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const n = Number(v.trim());
    return v.trim() && Number.isFinite(n) ? n : 0;
  }
  if (Array.isArray(v)) return v.length;
  return 0;
};
const str = (v: CalcValue): string => (v === null ? "" : Array.isArray(v) ? v.map(str).join(", ") : String(v));
const truthy = (v: CalcValue) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== "" && v !== 0 && v !== false);
const flat = (args: CalcValue[]): CalcValue[] => args.flatMap((a) => (Array.isArray(a) ? flat(a) : [a]));
const nums = (args: CalcValue[]) => flat(args).filter((v) => v !== null && v !== "").map(num);
const toDate = (v: CalcValue) => {
  const d = typeof v === "string" ? Date.parse(v.length === 10 ? `${v}T00:00:00Z` : v) : NaN;
  return Number.isNaN(d) ? null : d;
};

type Fn = (args: CalcValue[]) => CalcValue;
const FNS: Record<string, Fn> = {
  if: (a) => (truthy(a[0] ?? null) ? (a[1] ?? null) : (a[2] ?? null)),
  min: (a) => (nums(a).length ? Math.min(...nums(a)) : 0),
  max: (a) => (nums(a).length ? Math.max(...nums(a)) : 0),
  sum: (a) => nums(a).reduce((s, x) => s + x, 0),
  avg: (a) => {
    const xs = nums(a);
    return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
  },
  round: (a) => {
    const d = Math.max(0, Math.min(10, Math.trunc(num(a[1] ?? 0))));
    const f = 10 ** d;
    return Math.round(num(a[0] ?? 0) * f) / f;
  },
  floor: (a) => Math.floor(num(a[0] ?? 0)),
  ceil: (a) => Math.ceil(num(a[0] ?? 0)),
  abs: (a) => Math.abs(num(a[0] ?? 0)),
  number: (a) => num(a[0] ?? 0),
  text: (a) => str(a[0] ?? null),
  len: (a) => (Array.isArray(a[0]) ? a[0].length : str(a[0] ?? null).length),
  count: (a) => flat(a).filter(truthy).length,
  lower: (a) => str(a[0] ?? null).toLowerCase(),
  upper: (a) => str(a[0] ?? null).toUpperCase(),
  trim: (a) => str(a[0] ?? null).trim(),
  concat: (a) => a.map(str).join(""),
  contains: (a) => {
    const hay = a[0] ?? null;
    const needle = str(a[1] ?? null).toLowerCase();
    return Array.isArray(hay) ? hay.some((h) => str(h).toLowerCase() === needle) : str(hay).toLowerCase().includes(needle);
  },
  empty: (a) => !truthy(a[0] ?? null),
  and: (a) => a.every(truthy),
  or: (a) => a.some(truthy),
  not: (a) => !truthy(a[0] ?? null),
  today: () => new Date().toISOString().slice(0, 10),
  days_between: (a) => {
    const x = toDate(a[0] ?? null);
    const y = toDate(a[1] ?? null);
    return x === null || y === null ? 0 : Math.round((y - x) / 86_400_000);
  },
  age: (a) => {
    const d = toDate(a[0] ?? null);
    if (d === null) return 0;
    const b = new Date(d);
    const now = new Date();
    let years = now.getUTCFullYear() - b.getUTCFullYear();
    if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) years--;
    return years;
  },
};

export const FUNCTION_NAMES = Object.keys(FNS);

function evaluate(n: Node, lookup: (name: string) => CalcValue, depth = 0): CalcValue {
  if (depth > 200) throw new Error("Formula too deep");
  switch (n.k) {
    case "num":
    case "str":
    case "bool":
      return n.v;
    case "name":
      return lookup(n.v);
    case "unary": {
      const a = evaluate(n.a, lookup, depth + 1);
      return n.op === "-" ? -num(a) : !truthy(a);
    }
    case "call":
      if (n.fn === "if") {
        // Only evaluate the branch that's taken.
        const c = evaluate(n.args[0] ?? { k: "bool", v: false }, lookup, depth + 1);
        const branch = truthy(c) ? n.args[1] : n.args[2];
        return branch ? evaluate(branch, lookup, depth + 1) : null;
      }
      return FNS[n.fn]!(n.args.map((a) => evaluate(a, lookup, depth + 1)));
    case "bin": {
      const a = evaluate(n.a, lookup, depth + 1);
      if (n.op === "&&") return truthy(a) ? truthy(evaluate(n.b, lookup, depth + 1)) : false;
      if (n.op === "||") return truthy(a) ? true : truthy(evaluate(n.b, lookup, depth + 1));
      const b = evaluate(n.b, lookup, depth + 1);
      switch (n.op) {
        case "+":
          return typeof a === "string" || typeof b === "string" ? str(a) + str(b) : num(a) + num(b);
        case "-":
          return num(a) - num(b);
        case "*":
          return num(a) * num(b);
        case "/":
          return num(b) === 0 ? 0 : num(a) / num(b);
        case "%":
          return num(b) === 0 ? 0 : num(a) % num(b);
        case "^":
          return num(a) ** num(b);
        case "==":
          return typeof a === "number" || typeof b === "number" ? num(a) === num(b) : str(a).toLowerCase() === str(b).toLowerCase();
        case "!=":
          return typeof a === "number" || typeof b === "number" ? num(a) !== num(b) : str(a).toLowerCase() !== str(b).toLowerCase();
        case "<":
          return num(a) < num(b);
        case "<=":
          return num(a) <= num(b);
        case ">":
          return num(a) > num(b);
        case ">=":
          return num(a) >= num(b);
      }
    }
  }
  return null;
}

const cache = new Map<string, Node | Error>();
function compiled(src: string): Node | Error {
  let c = cache.get(src);
  if (!c) {
    try {
      c = parse(src);
    } catch (e) {
      c = e instanceof Error ? e : new Error(String(e));
    }
    if (cache.size > 500) cache.clear();
    cache.set(src, c);
  }
  return c;
}

/** Problem with a formula, for the builder, or null when it parses. */
export function formulaError(src: string): string | null {
  if (!src.trim()) return "Write a formula";
  const c = compiled(src);
  return c instanceof Error ? c.message : null;
}

/** Runs a formula. Bad formulas and runtime problems give null instead of throwing. */
export function runFormula(src: string, lookup: (name: string) => CalcValue): CalcValue {
  const c = compiled(src);
  if (c instanceof Error) return null;
  try {
    const v = evaluate(c, lookup);
    if (typeof v === "number" && !Number.isFinite(v)) return 0;
    if (typeof v === "number") return Math.round(v * 1e9) / 1e9;
    return v;
  } catch {
    return null;
  }
}

/** Names a formula reads, so the builder can warn about typos. */
export function formulaNames(src: string): string[] {
  const c = compiled(src);
  if (c instanceof Error) return [];
  const out = new Set<string>();
  const walk = (n: Node) => {
    if (n.k === "name") out.add(n.v);
    else if (n.k === "unary") walk(n.a);
    else if (n.k === "bin") {
      walk(n.a);
      walk(n.b);
    } else if (n.k === "call") n.args.forEach(walk);
  };
  walk(c);
  return [...out];
}
