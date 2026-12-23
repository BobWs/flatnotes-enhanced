/**
 * spreadsheetFormula.js
 *
 * Formula engine for spreadsheet blocks. Pure functions, no DOM, no Vue.
 *
 * Supported:
 *   references   A1, $A$1 (the $ is accepted and ignored), A1:C3, A:C, A
 *   shorthands   =SUM<  (all cells left in this row)   =SUM^  (all cells above)
 *   operators    + - * / ^   comparisons = <> < <= > >=   unary minus   ( )
 *   functions    SUM AVG AVERAGE MUL PRODUCT MIN MAX COUNT MEDIAN ROUND ABS
 *                SQRT IF
 *
 * Results are a number or one of the error strings #ERR, #DIV/0!, #CIRC!, #REF!
 * (#REF! is written into a formula when the row or column it pointed at was deleted).
 * Blank cells count as 0 when referenced directly and are skipped in ranges.
 * Errors propagate: a range that contains an error cell yields that error.
 */

export const ERR = "#ERR";
export const DIV0 = "#DIV/0!";
export const CIRC = "#CIRC!";
export const REF = "#REF!";

const ERROR_CODES = new Set([ERR, DIV0, CIRC, REF]);

/** True for the error strings the engine produces. */
export function isErrorValue(v) {
  return typeof v === "string" && ERROR_CODES.has(v);
}

class FormulaError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// ─── Column helpers ───────────────────────────────────────────────────────────

/** 0 → A, 25 → Z, 26 → AA */
export function colLetter(ci) {
  let r = "";
  let n = ci;
  do {
    r = String.fromCharCode(65 + (n % 26)) + r;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return r;
}

/** A → 0, Z → 25, AA → 26 */
export function colIndex(letter) {
  let idx = 0;
  for (let i = 0; i < letter.length; i++) idx = idx * 26 + (letter.charCodeAt(i) - 64);
  return idx - 1;
}

export function isFormula(raw) {
  return typeof raw === "string" && raw.startsWith("=");
}

// ─── Shorthands ───────────────────────────────────────────────────────────────

/** Expand =SUM< and =SUM^ for the cell at (ri, ci); other formulas are returned as is. */
export function expandShorthands(formula, ri, ci) {
  if (!isFormula(formula)) return formula;
  if (/^=SUM</i.test(formula)) {
    return ci === 0 ? "=0" : `=SUM(${colLetter(0)}${ri + 1}:${colLetter(ci - 1)}${ri + 1})`;
  }
  if (/^=SUM\^/i.test(formula)) {
    return ri === 0 ? "=0" : `=SUM(${colLetter(ci)}1:${colLetter(ci)}${ri})`;
  }
  return formula;
}

// ─── Tokenizer ────────────────────────────────────────────────────────────────

/**
 * @param {string} expr formula text without the leading "="
 * @returns {Array<{type:string, value?:any}>}
 * @throws {FormulaError} on a character the grammar does not know
 */
export function tokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }

    if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(expr.slice(i));
      if (!m) throw new FormulaError(ERR);
      tokens.push({ type: "num", value: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }

    if (/[A-Za-z$]/.test(ch)) {
      let ident = "";
      while (i < expr.length && /[A-Za-z0-9$]/.test(expr[i])) ident += expr[i++];
      ident = ident.replace(/\$/g, "").toUpperCase();
      if (!ident) throw new FormulaError(ERR);
      if (expr[i] === ":") {
        i++;
        let second = "";
        while (i < expr.length && /[A-Za-z0-9$]/.test(expr[i])) second += expr[i++];
        second = second.replace(/\$/g, "").toUpperCase();
        if (!second) throw new FormulaError(ERR);
        tokens.push({ type: "range", value: [ident, second] });
      } else if (expr[i] === "(") {
        tokens.push({ type: "func", value: ident });
      } else {
        tokens.push({ type: "ref", value: ident });
      }
      continue;
    }

    if (ch === "#") {
      if (/^#REF!/i.test(expr.slice(i))) {
        tokens.push({ type: "referr" });
        i += 5;
        continue;
      }
      throw new FormulaError(ERR);
    }

    const two = expr.slice(i, i + 2);
    if (two === "<>" || two === "<=" || two === ">=") {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    if (ch === "(") { tokens.push({ type: "lparen" }); i++; continue; }
    if (ch === ")") { tokens.push({ type: "rparen" }); i++; continue; }
    if (ch === ",") { tokens.push({ type: "comma" }); i++; continue; }
    if ("+-*/^=<>".includes(ch)) { tokens.push({ type: "op", value: ch }); i++; continue; }
    throw new FormulaError(ERR);
  }
  return tokens;
}

// ─── Evaluator ────────────────────────────────────────────────────────────────

/**
 * Evaluate every formula cell of a sheet.
 *
 * @param {string[][]} rows raw cell values ("=…" for formulas)
 * @returns {{ evaluate:(ri:number, ci:number)=>number|string, results:Map<string, number|string> }}
 *          `results` maps "ri,ci" → value for every formula cell.
 */
export function createSheetEvaluator(rows) {
  const numRows = rows.length;
  const numCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const cache = new Map();
  const visiting = new Set();

  const raw = (ri, ci) => rows[ri]?.[ci] ?? "";

  /** Number held by a cell; throws for an error cell. `direct` = named reference, not a range member. */
  function cellNumber(ri, ci, direct) {
    const text = raw(ri, ci);
    if (isFormula(text)) {
      const v = evaluate(ri, ci);
      if (typeof v === "number") return v;
      throw new FormulaError(v);
    }
    const trimmed = String(text).trim();
    if (trimmed === "") return direct ? 0 : NaN;
    const n = parseFloat(trimmed.replace(/^[\s$€£¥]+/, ""));
    if (Number.isNaN(n) && direct) throw new FormulaError(ERR);
    return n;
  }

  function columnValues(ci) {
    const vals = [];
    for (let ri = 0; ri < numRows; ri++) {
      const n = cellNumber(ri, ci, false);
      if (!Number.isNaN(n)) vals.push(n);
    }
    return vals;
  }

  function rangeValues(a, b) {
    const cellA = /^([A-Z]+)(\d+)$/.exec(a);
    const cellB = /^([A-Z]+)(\d+)$/.exec(b);
    if (cellA && cellB) {
      const ciA = colIndex(cellA[1]);
      const ciB = colIndex(cellB[1]);
      const riA = parseInt(cellA[2], 10) - 1;
      const riB = parseInt(cellB[2], 10) - 1;
      const vals = [];
      for (let ri = Math.max(0, Math.min(riA, riB)); ri <= Math.min(numRows - 1, Math.max(riA, riB)); ri++) {
        for (let ci = Math.min(ciA, ciB); ci <= Math.min(numCols - 1, Math.max(ciA, ciB)); ci++) {
          const n = cellNumber(ri, ci, false);
          if (!Number.isNaN(n)) vals.push(n);
        }
      }
      return vals;
    }
    if (/^[A-Z]+$/.test(a) && /^[A-Z]+$/.test(b)) {
      const ciA = colIndex(a);
      const ciB = colIndex(b);
      const vals = [];
      for (let ci = Math.min(ciA, ciB); ci <= Math.max(ciA, ciB); ci++) vals.push(...columnValues(ci));
      return vals;
    }
    throw new FormulaError(ERR);
  }

  function run(tokens) {
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const expect = (type) => {
      const t = next();
      if (t?.type !== type) throw new FormulaError(ERR);
      return t;
    };
    const isOp = (...ops) => peek()?.type === "op" && ops.includes(peek().value);
    const nums = (args) =>
      args.flatMap((a) => (Array.isArray(a) ? a : [a])).filter((v) => typeof v === "number" && !Number.isNaN(v));
    const scalar = (v) => {
      if (Array.isArray(v)) return v.reduce((a, b) => a + b, 0);
      if (typeof v !== "number" || Number.isNaN(v)) throw new FormulaError(ERR);
      return v;
    };

    function comparison() {
      let left = additive();
      while (isOp("=", "<>", "<", "<=", ">", ">=")) {
        const op = next().value;
        const a = scalar(left);
        const b = scalar(additive());
        left = Number(
          op === "=" ? a === b : op === "<>" ? a !== b : op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : a >= b,
        );
      }
      return left;
    }
    function additive() {
      let left = multiplicative();
      while (isOp("+", "-")) {
        const op = next().value;
        const right = scalar(multiplicative());
        left = op === "+" ? scalar(left) + right : scalar(left) - right;
      }
      return left;
    }
    function multiplicative() {
      let left = power();
      while (isOp("*", "/")) {
        const op = next().value;
        const right = scalar(power());
        if (op === "*") left = scalar(left) * right;
        else {
          if (right === 0) throw new FormulaError(DIV0);
          left = scalar(left) / right;
        }
      }
      return left;
    }
    function power() {
      let left = unary();
      while (isOp("^")) {
        next();
        left = Math.pow(scalar(left), scalar(unary()));
      }
      return left;
    }
    function unary() {
      if (isOp("-")) {
        next();
        return -scalar(unary());
      }
      if (isOp("+")) {
        next();
        return unary();
      }
      return primary();
    }
    // Arguments are evaluated eagerly; an error is kept as a value so IF can
    // ignore the branch it does not take.
    function argument() {
      try {
        return comparison();
      } catch (e) {
        if (e instanceof FormulaError) return e;
        throw e;
      }
    }
    function argList() {
      const args = [];
      if (peek()?.type === "rparen") return args;
      args.push(argument());
      while (peek()?.type === "comma") {
        next();
        args.push(argument());
      }
      return args;
    }
    function callFunction(name, args) {
      if (name === "IF") {
        if (args.length < 2 || args.length > 3) throw new FormulaError(ERR);
        const [cond, whenTrue, whenFalse = 0] = args;
        if (cond instanceof FormulaError) throw cond;
        const chosen = scalar(cond) !== 0 ? whenTrue : whenFalse;
        if (chosen instanceof FormulaError) throw chosen;
        return chosen;
      }
      for (const a of args) if (a instanceof FormulaError) throw a;
      const n = nums(args);
      switch (name) {
        case "SUM": return n.reduce((a, b) => a + b, 0);
        case "AVG":
        case "AVERAGE": return n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0;
        case "MUL":
        case "PRODUCT": return n.reduce((a, b) => a * b, 1);
        case "MIN": return n.length ? Math.min(...n) : NaN;
        case "MAX": return n.length ? Math.max(...n) : NaN;
        case "COUNT": return n.length;
        case "MEDIAN": {
          if (!n.length) return NaN;
          const s = [...n].sort((a, b) => a - b);
          const mid = s.length >> 1;
          return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
        }
        case "ROUND": {
          const [v, d = 0] = args.map(scalar);
          const p = Math.pow(10, d);
          return Math.round(v * p) / p;
        }
        case "ABS": return Math.abs(scalar(args[0]));
        case "SQRT": return Math.sqrt(scalar(args[0]));
        default: throw new FormulaError(ERR);
      }
    }
    function primary() {
      const t = next();
      if (!t) throw new FormulaError(ERR);
      switch (t.type) {
        case "num": return t.value;
        case "referr": throw new FormulaError(REF);
        case "range": return rangeValues(t.value[0], t.value[1]);
        case "ref": {
          const m = /^([A-Z]+)(\d+)$/.exec(t.value);
          if (m) {
            const ci = colIndex(m[1]);
            const ri = parseInt(m[2], 10) - 1;
            if (ri < 0 || ri >= numRows || ci < 0 || ci >= numCols) throw new FormulaError(ERR);
            return cellNumber(ri, ci, true);
          }
          if (/^[A-Z]+$/.test(t.value)) return columnValues(colIndex(t.value));
          throw new FormulaError(ERR);
        }
        case "func": {
          expect("lparen");
          const args = argList();
          expect("rparen");
          return callFunction(t.value, args);
        }
        case "lparen": {
          const v = comparison();
          expect("rparen");
          return v;
        }
        default: throw new FormulaError(ERR);
      }
    }

    const result = comparison();
    if (pos < tokens.length) throw new FormulaError(ERR);
    return result;
  }

  /** Value of the formula in cell (ri, ci): a number or an error string. */
  function evaluate(ri, ci) {
    const key = `${ri},${ci}`;
    if (cache.has(key)) return cache.get(key);
    if (visiting.has(key)) throw new FormulaError(CIRC);
    visiting.add(key);
    let result;
    try {
      const expanded = expandShorthands(raw(ri, ci), ri, ci);
      const value = run(tokenize(expanded.slice(1)));
      const n = Array.isArray(value) ? value.reduce((a, b) => a + b, 0) : value;
      result = typeof n === "number" && Number.isFinite(n) ? n : ERR;
    } catch (e) {
      result = e instanceof FormulaError ? e.code : ERR;
    } finally {
      visiting.delete(key);
    }
    cache.set(key, result);
    return result;
  }

  const results = new Map();
  for (let ri = 0; ri < numRows; ri++) {
    for (let ci = 0; ci < rows[ri].length; ci++) {
      if (isFormula(rows[ri][ci])) results.set(`${ri},${ci}`, evaluate(ri, ci));
    }
  }
  return { evaluate, results };
}

/**
 * Evaluate a single formula string against a sheet, as if it sat in (ri, ci).
 * Used for the live preview in the formula bar.
 */
export function evaluateFormulaAt(formula, ri, ci, rows) {
  const copy = rows.map((r) => [...r]);
  while (copy.length <= ri) copy.push([]);
  while (copy[ri].length <= ci) copy[ri].push("");
  copy[ri][ci] = formula;
  return createSheetEvaluator(copy).evaluate(ri, ci);
}
