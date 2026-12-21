// Syntax-aware ban-list checker (task L2; docs/ARCHITECTURE.md, section 5, step 5).
// Uses web-tree-sitter with the C++ WASM grammar plus macro expansion and lexical
// scope tracking. Generic across problems: it reads only the source code and the
// constraint's bannedNames.
import { createRequire } from "node:module";
import type ParserType from "web-tree-sitter";
import type { Constraint, ConstraintResult, EvidenceLine } from "./types.ts";

const require = createRequire(import.meta.url);
const Parser = require("web-tree-sitter") as typeof ParserType;

let parserReady: Promise<ParserType> | null = null;

async function getCppParser(): Promise<ParserType> {
  if (!parserReady) {
    parserReady = (async () => {
      await Parser.init();
      const wasmPath =
        require.resolve("tree-sitter-wasms/out/tree-sitter-cpp.wasm");
      const cppLang = await Parser.Language.load(wasmPath);
      const parser = new Parser();
      parser.setLanguage(cppLang);
      return parser;
    })();
  }
  return parserReady;
}

const CPP_KEYWORDS = new Set([
  "alignas",
  "alignof",
  "asm",
  "auto",
  "bool",
  "break",
  "case",
  "catch",
  "char",
  "char8_t",
  "char16_t",
  "char32_t",
  "class",
  "concept",
  "const",
  "consteval",
  "constexpr",
  "constinit",
  "const_cast",
  "continue",
  "co_await",
  "co_return",
  "co_yield",
  "decltype",
  "default",
  "delete",
  "do",
  "double",
  "dynamic_cast",
  "else",
  "enum",
  "explicit",
  "export",
  "extern",
  "false",
  "float",
  "for",
  "friend",
  "goto",
  "if",
  "inline",
  "int",
  "long",
  "mutable",
  "namespace",
  "new",
  "noexcept",
  "nullptr",
  "operator",
  "private",
  "protected",
  "public",
  "register",
  "reinterpret_cast",
  "requires",
  "return",
  "short",
  "signed",
  "sizeof",
  "static",
  "static_assert",
  "static_cast",
  "struct",
  "switch",
  "template",
  "this",
  "thread_local",
  "throw",
  "true",
  "try",
  "typedef",
  "typeid",
  "typename",
  "union",
  "unsigned",
  "using",
  "virtual",
  "void",
  "volatile",
  "wchar_t",
  "while",
]);

interface BannedSpecs {
  keywords: Set<string>;
  /** Full canonical qualified names without leading "::", e.g. "std::sort", "std::ranges::sort". */
  qualified: Map<string, { nsParts: string[]; symbol: string }>;
  /** Unqualified non-keyword names, e.g. "qsort", "__gcd", "rbegin". */
  unqualified: Set<string>;
}

function parseBannedSpecs(bannedNames: string[]): BannedSpecs {
  const keywords = new Set<string>();
  const qualified = new Map<string, { nsParts: string[]; symbol: string }>();
  const unqualified = new Set<string>();

  for (const raw of bannedNames) {
    const name = raw.trim().replace(/^::/, "");
    if (!name) continue;
    if (CPP_KEYWORDS.has(name)) {
      keywords.add(name);
    } else if (name.includes("::")) {
      const parts = name.split("::").filter((p) => p !== "");
      if (parts.length >= 2) {
        const symbol = parts[parts.length - 1]!;
        const nsParts = parts.slice(0, -1);
        qualified.set(parts.join("::"), { nsParts, symbol });
      } else if (parts.length === 1) {
        unqualified.add(parts[0]!);
      }
    } else {
      unqualified.add(name);
    }
  }
  return { keywords, qualified, unqualified };
}

interface MacroDef {
  name: string;
  params: string[] | null;
  body: string;
  defLine: number;
}

/** Strips C/C++ comments from a single-line macro body while keeping strings intact. */
function stripMacroComments(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (ch === "/" && next === "/") {
      break;
    }
    if (ch === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end === -1) break;
      out += " ";
      i = end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i++;
      while (i < text.length) {
        const c = text[i]!;
        out += c;
        if (c === "\\") {
          if (i + 1 < text.length) {
            out += text[i + 1]!;
            i += 2;
            continue;
          }
        }
        i++;
        if (c === quote) break;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Collects #define macros (joining backslash line continuations). */
function extractMacros(lines: string[]): Map<string, MacroDef> {
  const macros = new Map<string, MacroDef>();
  let inBlockComment = false;

  for (let idx = 0; idx < lines.length; idx++) {
    let line = lines[idx]!;
    if (inBlockComment) {
      const closeIdx = line.indexOf("*/");
      if (closeIdx === -1) continue;
      line = line.slice(closeIdx + 2);
      inBlockComment = false;
    }

    // Check if an unclosed block comment starts on a non-directive line.
    const trimmed = line.trimStart();
    if (!trimmed.startsWith("#")) {
      let i = 0;
      while (i < line.length) {
        const c = line[i]!;
        const n = line[i + 1];
        if (c === "/" && n === "/") break;
        if (c === "/" && n === "*") {
          const end = line.indexOf("*/", i + 2);
          if (end === -1) {
            inBlockComment = true;
            break;
          }
          i = end + 2;
          continue;
        }
        if (c === '"' || c === "'") {
          const q = c;
          i++;
          while (i < line.length) {
            if (line[i] === "\\") {
              i += 2;
              continue;
            }
            if (line[i] === q) {
              i++;
              break;
            }
            i++;
          }
          continue;
        }
        i++;
      }
      continue;
    }

    const startLine = idx + 1;
    let combined = trimmed;
    while (combined.endsWith("\\") && idx + 1 < lines.length) {
      combined = combined.slice(0, -1) + " " + lines[++idx]!.trimStart();
    }

    const undefMatch = /^#\s*undef\s+([A-Za-z_]\w*)/.exec(combined);
    if (undefMatch) {
      macros.delete(undefMatch[1]!);
      continue;
    }

    const defMatch = /^#\s*define\s+([A-Za-z_]\w*)(.*)$/.exec(combined);
    if (!defMatch) continue;
    const name = defMatch[1]!;
    const rest = defMatch[2] ?? "";

    // In C++, no space before '(' means a function-like macro.
    let params: string[] | null = null;
    let bodyRaw = rest;
    if (rest.startsWith("(")) {
      const closeParen = rest.indexOf(")");
      if (closeParen !== -1) {
        const paramList = rest.slice(1, closeParen).trim();
        params =
          paramList === ""
            ? []
            : paramList.split(",").map((p) => p.trim().replace(/\.\.\.$/, ""));
        bodyRaw = rest.slice(closeParen + 1);
      }
    }
    const body = stripMacroComments(bodyRaw).trim();
    macros.set(name, { name, params, body, defLine: startLine });
  }
  return macros;
}

/** Parses `(arg1, arg2, ...)` starting at `openParenIndex` in `source`. */
function parseCallArgs(
  source: string,
  openParenIndex: number,
): { args: string[]; endIndex: number } | null {
  if (source[openParenIndex] !== "(") return null;
  const args: string[] = [];
  let depth = 1;
  let current = "";
  let i = openParenIndex + 1;

  while (i < source.length && depth > 0) {
    const ch = source[i]!;
    if (ch === '"' || ch === "'") {
      const quote = ch;
      current += ch;
      i++;
      while (i < source.length) {
        const c = source[i]!;
        current += c;
        if (c === "\\") {
          if (i + 1 < source.length) {
            current += source[i + 1]!;
            i += 2;
            continue;
          }
        }
        i++;
        if (c === quote) break;
      }
      continue;
    }
    if (ch === "(") {
      depth++;
      current += ch;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        if (current.trim() !== "" || args.length > 0) {
          args.push(current.trim());
        }
        return { args, endIndex: i + 1 };
      }
      current += ch;
    } else if (ch === "," && depth === 1) {
      args.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
    i++;
  }
  return null;
}

function substituteMacroParams(
  body: string,
  params: string[] | null,
  args: string[],
): string {
  let result = body;
  if (params && params.length > 0) {
    const paramMap = new Map<string, string>();
    params.forEach((p, idx) => {
      if (p) paramMap.set(p, args[idx] ?? "");
    });
    // Replace parameter tokens outside quotes.
    result = result.replace(/\b([A-Za-z_]\w*)\b/g, (m, id: string) =>
      paramMap.has(id) ? paramMap.get(id)! : m,
    );
  }
  // Evaluate token-pasting `##`.
  result = result.replace(/\s*##\s*/g, "");
  return result;
}

/**
 * How much work one check may do. The rules run in the worker, outside the sandbox,
 * on hostile code (PA#4): a macro chain of ten copies per level expands to 10^8
 * tokens. Past either limit the check stops and gives unsure (rule_error), so the
 * TA looks at it instead of the worker hanging. Ordinary code stays far below both.
 */
interface RuleBudget {
  /** Characters produced by macro expansion, summed over every use in the source. */
  expandedChars: number;
  /** Syntax nodes visited, macro expansions included. */
  visitedNodes: number;
}

/** The size of the largest submission (SUBMIT_BODY_LIMIT). */
export const MAX_EXPANDED_CHARS = 256 * 1024;
export const MAX_VISITED_NODES = 1_000_000;

class RuleBudgetExceeded extends Error {}

function spendChars(budget: RuleBudget, chars: number): void {
  budget.expandedChars += chars;
  if (budget.expandedChars > MAX_EXPANDED_CHARS) throw new RuleBudgetExceeded();
}

function expandTextMacros(
  text: string,
  macros: Map<string, MacroDef>,
  budget: RuleBudget,
  depth = 0,
  visited = new Set<string>(),
  defLines = new Set<number>(),
): { expanded: string; defLines: number[] } {
  if (depth >= 8) {
    spendChars(budget, text.length);
    return { expanded: text, defLines: [...defLines] };
  }
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const literalStart = i;
      out += ch;
      i++;
      while (i < text.length) {
        const c = text[i]!;
        out += c;
        if (c === "\\" && i + 1 < text.length) {
          out += text[i + 1]!;
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      spendChars(budget, i - literalStart);
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < text.length && /\w/.test(text[j]!)) j++;
      const ident = text.slice(i, j);
      const macro = macros.get(ident);
      if (macro && !visited.has(ident)) {
        if (macro.params !== null) {
          let k = j;
          while (k < text.length && /\s/.test(text[k]!)) k++;
          const parsed = parseCallArgs(text, k);
          if (parsed) {
            defLines.add(macro.defLine);
            const sub = substituteMacroParams(
              macro.body,
              macro.params,
              parsed.args,
            );
            const nextVisited = new Set(visited);
            nextVisited.add(ident);
            const inner = expandTextMacros(
              sub,
              macros,
              budget,
              depth + 1,
              nextVisited,
              defLines,
            );
            out += inner.expanded;
            i = parsed.endIndex;
            continue;
          }
        } else {
          defLines.add(macro.defLine);
          const nextVisited = new Set(visited);
          nextVisited.add(ident);
          const inner = expandTextMacros(
            macro.body,
            macros,
            budget,
            depth + 1,
            nextVisited,
            defLines,
          );
          out += inner.expanded;
          i = j;
          continue;
        }
      }
      out += ident;
      spendChars(budget, ident.length);
      i = j;
      continue;
    }
    out += ch;
    spendChars(budget, 1);
    i++;
  }
  return { expanded: out, defLines: [...defLines] };
}

interface Scope {
  parent: Scope | null;
  usingNamespaces: Set<string>;
  usingTargets: Map<string, string>;
  nsAliases: Map<string, string[]>;
  declaredSymbols: Set<string>;
}

function createScope(parent: Scope | null): Scope {
  return {
    parent,
    usingNamespaces: new Set(),
    usingTargets: new Map(),
    nsAliases: new Map(),
    declaredSymbols: new Set(),
  };
}

function isDeclaredInScopeChain(scope: Scope, name: string): boolean {
  let cur: Scope | null = scope;
  while (cur) {
    if (cur.declaredSymbols.has(name)) return true;
    cur = cur.parent;
  }
  return false;
}

function findUsingTarget(scope: Scope, name: string): string | null {
  let cur: Scope | null = scope;
  while (cur) {
    if (cur.declaredSymbols.has(name)) return null;
    const target = cur.usingTargets.get(name);
    if (target) return target;
    cur = cur.parent;
  }
  return null;
}

function isNamespaceActive(
  scope: Scope,
  nsName: string,
  symbol: string,
): boolean {
  let cur: Scope | null = scope;
  while (cur) {
    if (cur.declaredSymbols.has(symbol)) return false;
    if (cur.usingNamespaces.has(nsName)) return true;
    cur = cur.parent;
  }
  return false;
}

function resolveNsAlias(scope: Scope, firstPart: string): string[] {
  let cur: Scope | null = scope;
  while (cur) {
    const alias = cur.nsAliases.get(firstPart);
    if (alias) return alias;
    cur = cur.parent;
  }
  return [firstPart];
}

/** Flattens a tree-sitter qualified_identifier into identifier parts. */
function flattenQualified(node: ParserType.SyntaxNode): string[] {
  if (node.type === "qualified_identifier") {
    const scopeNode = node.childForFieldName("scope");
    const nameNode = node.childForFieldName("name");
    const left = scopeNode ? flattenQualified(scopeNode) : [];
    const right = nameNode ? flattenQualified(nameNode) : [];
    return [...left, ...right];
  }
  if (node.type === "template_type") {
    const nameNode = node.childForFieldName("name");
    return nameNode ? flattenQualified(nameNode) : [];
  }
  if (
    node.type === "identifier" ||
    node.type === "namespace_identifier" ||
    node.type === "type_identifier"
  ) {
    return [node.text];
  }
  return [];
}

// Follow only the declarator, never a type, initializer or parameter list.
function declaredNames(node: ParserType.SyntaxNode | null): string[] {
  if (!node) return [];
  switch (node.type) {
    case "identifier":
    case "type_identifier":
    case "field_identifier":
      return [node.text];
    case "structured_binding_declarator":
      return node.namedChildren
        .filter((c) => c.type === "identifier")
        .map((c) => c.text);
    case "reference_declarator":
    case "parenthesized_declarator":
      return declaredNames(
        node.namedChildren.find((c) => c.type !== "comment") ?? null,
      );
    case "init_declarator":
    case "pointer_declarator":
    case "array_declarator":
    case "function_declarator":
      return declaredNames(node.childForFieldName("declarator"));
    default:
      return [];
  }
}

function declare(node: ParserType.SyntaxNode | null, scope: Scope): void {
  for (const name of declaredNames(node)) scope.declaredSymbols.add(name);
}

const SKIP_SUBTREE_TYPES = new Set([
  "comment",
  "string_literal",
  "raw_string_literal",
  "char_literal",
  "system_lib_string",
  "concatenated_string",
  "preproc_include",
  "preproc_def",
  "preproc_function_def",
]);

interface AnalysisContext {
  specs: BannedSpecs;
  macros: Map<string, MacroDef>;
  sourceCode: string;
  parser: ParserType;
  userClassMembers: Set<string>;
  matchedLines: Set<number>;
  /** Extra lines attributed when a violation happens inside an expanded macro. */
  attributionLines: number[] | null;
  /** Shared by the macro expansions, so every use counts against one limit. */
  budget: RuleBudget;
}

function recordLine(ctx: AnalysisContext, oneBasedLine: number): void {
  if (ctx.attributionLines) {
    for (const l of ctx.attributionLines) ctx.matchedLines.add(l);
  } else {
    ctx.matchedLines.add(oneBasedLine);
  }
}

function registerScopeDeclaration(
  node: ParserType.SyntaxNode,
  scope: Scope,
  ctx: AnalysisContext,
): void {
  if (node.type === "using_declaration") {
    const hasNamespaceKw = node.children.some(
      (c) => !c.isNamed() && c.type === "namespace",
    );
    if (hasNamespaceKw) {
      const target = node.namedChildren[0];
      if (target) {
        const parts = flattenQualified(target);
        if (parts.length > 0) scope.usingNamespaces.add(parts.join("::"));
      }
    } else {
      const target = node.namedChildren[0];
      if (target) {
        const parts = flattenQualified(target);
        if (parts.length >= 2) {
          const sym = parts[parts.length - 1]!;
          scope.usingTargets.set(sym, parts.join("::"));
        }
      }
    }
    return;
  }

  if (node.type === "namespace_alias_definition") {
    const aliasNode = node.childForFieldName("name");
    const targetNode = node.namedChildren.find((c) => c.id !== aliasNode?.id);
    if (aliasNode && targetNode) {
      const parts = flattenQualified(targetNode);
      if (parts.length > 0) scope.nsAliases.set(aliasNode.text, parts);
    }
    return;
  }

  if (node.type === "template_declaration") {
    const target = node.lastNamedChild;
    if (target) registerScopeDeclaration(target, scope, ctx);
    return;
  }

  if (node.type === "function_definition") {
    declare(node.childForFieldName("declarator"), scope);
    return;
  }

  if (node.type === "field_declaration") {
    // One field declaration can contain several declarators and default values.
    // Only declarators introduce names, even when a default is an identifier.
    const cursor = node.walk();
    try {
      if (!cursor.gotoFirstChild()) return;
      do {
        if (cursor.currentFieldName() !== "declarator") continue;
        declare(cursor.currentNode(), scope);
      } while (cursor.gotoNextSibling());
    } finally {
      cursor.delete();
    }
    return;
  }

  if (node.type === "class_specifier" || node.type === "struct_specifier") {
    declare(node.childForFieldName("name"), scope);
    return;
  }

  if (node.type === "enum_specifier") {
    const nameNode = node.childForFieldName("name");
    if (nameNode) scope.declaredSymbols.add(nameNode.text);
    return;
  }

  if (node.type === "type_definition" || node.type === "alias_declaration") {
    const nameNode =
      node.type === "alias_declaration"
        ? node.childForFieldName("name")
        : node.childForFieldName("declarator");
    declare(nameNode, scope);
  }
}

// A prototype ends its parameter scope at the declarator. Definitions and
// handlers keep that same scope for their body. Defaults see earlier names.
function visitParameters(
  node: ParserType.SyntaxNode,
  scope: Scope,
  ctx: AnalysisContext,
): void {
  for (const param of node.namedChildren) {
    const decl = param.childForFieldName("declarator");
    if (!decl) {
      visitNode(param, scope, ctx);
      continue;
    }
    for (const part of param.namedChildren) {
      if (part.id === decl.id) declare(decl, scope);
      visitNode(part, scope, ctx);
    }
  }
}

function checkIdentifierAgainstBans(
  ident: string,
  line: number,
  scope: Scope,
  ctx: AnalysisContext,
): void {
  if (ctx.specs.unqualified.has(ident)) {
    if (!isDeclaredInScopeChain(scope, ident)) {
      recordLine(ctx, line);
      return;
    }
  }

  const usingTarget = findUsingTarget(scope, ident);
  if (usingTarget && ctx.specs.qualified.has(usingTarget)) {
    recordLine(ctx, line);
    return;
  }

  for (const spec of ctx.specs.qualified.values()) {
    if (spec.symbol !== ident) continue;
    const ns = spec.nsParts.join("::");
    if (isNamespaceActive(scope, ns, ident)) {
      recordLine(ctx, line);
      return;
    }
  }
}

function checkQualifiedAgainstBans(
  parts: string[],
  line: number,
  scope: Scope,
  ctx: AnalysisContext,
): void {
  if (parts.length < 2) return;
  const resolvedFirst = resolveNsAlias(scope, parts[0]!);
  const fullParts = [...resolvedFirst, ...parts.slice(1)];
  const canonical = fullParts.join("::");

  if (ctx.specs.qualified.has(canonical)) {
    recordLine(ctx, line);
    return;
  }

  // Handle partial qualification under an active `using namespace std;` (e.g. `ranges::sort`).
  const symbol = fullParts[fullParts.length - 1]!;
  for (const spec of ctx.specs.qualified.values()) {
    if (spec.symbol !== symbol) continue;
    const specParts = spec.nsParts;
    const prefixLen = specParts.length - (fullParts.length - 1);
    if (prefixLen > 0) {
      const prefixNs = specParts.slice(0, prefixLen).join("::");
      const restNs = specParts.slice(prefixLen).join("::");
      const givenNs = fullParts.slice(0, -1).join("::");
      if (restNs === givenNs && isNamespaceActive(scope, prefixNs, symbol)) {
        recordLine(ctx, line);
        return;
      }
    }
  }

  // Unqualified ban (e.g. `__gcd` or `qsort`) called as `std::__gcd` or `std::qsort`.
  if (fullParts.length === 2 && fullParts[0] === "std") {
    if (ctx.specs.unqualified.has(symbol)) {
      recordLine(ctx, line);
    }
  }
}

function expandAndCheckMacroNode(
  node: ParserType.SyntaxNode,
  scope: Scope,
  ctx: AnalysisContext,
): void {
  // Only expand macros from the original source (attributionLines === null).
  if (ctx.attributionLines !== null) return;
  const macro = ctx.macros.get(node.text);
  if (!macro) return;

  const invLine = node.startPosition.row + 1;
  let args: string[] = [];
  if (macro.params !== null) {
    let k = node.endIndex;
    while (k < ctx.sourceCode.length && /\s/.test(ctx.sourceCode[k]!)) k++;
    const parsed = parseCallArgs(ctx.sourceCode, k);
    if (parsed) args = parsed.args;
  }
  const sub = substituteMacroParams(macro.body, macro.params, args);
  const { expanded, defLines } = expandTextMacros(
    sub,
    ctx.macros,
    ctx.budget,
    1,
    new Set([macro.name]),
    new Set([macro.defLine]),
  );

  const wrapped = `void __leetkob_macro__() { ${expanded} ; }`;
  const tree = ctx.parser.parse(wrapped);
  try {
    const fnBody = tree.rootNode.firstNamedChild?.childForFieldName("body");
    const targetNode = fnBody ?? tree.rootNode;
    const innerCtx: AnalysisContext = {
      ...ctx,
      attributionLines: [...new Set([invLine, ...defLines])],
    };
    visitNode(targetNode, scope, innerCtx);
  } finally {
    tree.delete();
  }
}

function visitChildren(
  node: ParserType.SyntaxNode,
  scope: Scope,
  ctx: AnalysisContext,
  skipChildIds = new Set<number>(),
): void {
  for (const child of node.children) {
    if (skipChildIds.has(child.id)) continue;
    visitNode(child, scope, ctx);
  }
}

function visitNode(
  node: ParserType.SyntaxNode,
  scope: Scope,
  ctx: AnalysisContext,
): void {
  if (++ctx.budget.visitedNodes > MAX_VISITED_NODES) {
    throw new RuleBudgetExceeded();
  }
  if (SKIP_SUBTREE_TYPES.has(node.type)) return;

  const line = node.startPosition.row + 1;

  // Keyword checks
  if (
    (node.type === "for_statement" || node.type === "for_range_loop") &&
    ctx.specs.keywords.has("for")
  ) {
    recordLine(ctx, line);
  } else if (
    node.type === "while_statement" &&
    ctx.specs.keywords.has("while")
  ) {
    recordLine(ctx, line);
  } else if (node.type === "do_statement") {
    if (ctx.specs.keywords.has("do")) recordLine(ctx, line);
    if (ctx.specs.keywords.has("while")) {
      const whileTok = node.children.find(
        (c) => !c.isNamed() && c.type === "while",
      );
      if (whileTok) recordLine(ctx, whileTok.startPosition.row + 1);
    }
  } else if (node.type === "goto_statement" && ctx.specs.keywords.has("goto")) {
    recordLine(ctx, line);
  } else if (!node.isNamed() && ctx.specs.keywords.has(node.type)) {
    recordLine(ctx, line);
  }

  // Scope-creating nodes
  if (node.type === "translation_unit") {
    for (const child of node.namedChildren) {
      if (
        child.type === "function_definition" ||
        child.type === "class_specifier" ||
        child.type === "struct_specifier" ||
        child.type === "enum_specifier" ||
        child.type === "type_definition" ||
        child.type === "alias_declaration"
      ) {
        registerScopeDeclaration(child, scope, ctx);
      }
    }
    for (const child of node.children) {
      registerScopeDeclaration(child, scope, ctx);
      visitNode(child, scope, ctx);
    }
    return;
  }

  if (node.type === "namespace_definition") {
    const inner = createScope(scope);
    const body = node.childForFieldName("body");
    if (body) {
      for (const child of body.namedChildren) {
        if (
          child.type === "function_definition" ||
          child.type === "class_specifier" ||
          child.type === "struct_specifier" ||
          child.type === "enum_specifier"
        ) {
          registerScopeDeclaration(child, inner, ctx);
        }
      }
      for (const child of body.children) {
        registerScopeDeclaration(child, inner, ctx);
        visitNode(child, inner, ctx);
      }
    }
    return;
  }

  if (node.type === "compound_statement") {
    const inner = createScope(scope);
    for (const child of node.children) {
      registerScopeDeclaration(child, inner, ctx);
      visitNode(child, inner, ctx);
    }
    return;
  }

  if (node.type === "parameter_list") {
    visitParameters(node, createScope(scope), ctx);
    return;
  }

  if (
    node.type === "function_definition" ||
    node.type === "lambda_expression" ||
    node.type === "catch_clause"
  ) {
    const inner = createScope(scope);
    const decl = node.childForFieldName("declarator");
    let fn = decl;
    while (fn && !fn.childForFieldName("parameters"))
      fn = fn.childForFieldName("declarator");
    const params =
      fn?.childForFieldName("parameters") ??
      node.childForFieldName("parameters");
    for (const child of node.children) {
      if (params && child.id === params.id) {
        visitParameters(params, inner, ctx);
      } else if (fn && params && child.id === decl?.id) {
        visitParameters(params, inner, ctx);
        const skip = new Set([params.id]);
        const name = fn.childForFieldName("declarator");
        if (name) skip.add(name.id);
        visitChildren(fn, inner, ctx, skip);
      } else visitNode(child, inner, ctx);
    }
    return;
  }

  if (
    node.type === "if_statement" ||
    node.type === "switch_statement" ||
    node.type === "while_statement" ||
    node.type === "for_statement"
  ) {
    visitChildren(node, createScope(scope), ctx);
    return;
  }

  if (node.type === "for_range_loop") {
    const inner = createScope(scope);
    const decl = node.childForFieldName("declarator");
    const body = node.childForFieldName("body");
    for (const child of node.children) {
      if (child.id === decl?.id) continue;
      // The range expression still uses the enclosing binding.
      if (child.id === body?.id) declare(decl, inner);
      visitNode(child, inner, ctx);
    }
    return;
  }

  if (node.type === "enum_specifier") {
    const scoped = node.children.some(
      (c) => c.type === "class" || c.type === "struct",
    );
    const target = scoped ? createScope(scope) : scope;
    const body = node.childForFieldName("body");
    for (const child of node.namedChildren) {
      if (child.id !== body?.id) {
        visitNode(child, scope, ctx);
        continue;
      }
      for (const item of child.namedChildren) {
        const value = item.childForFieldName("value");
        if (value) visitNode(value, target, ctx);
        declare(item.childForFieldName("name"), target);
      }
    }
    return;
  }

  if (node.type === "class_specifier" || node.type === "struct_specifier") {
    const inner = createScope(scope);
    const body = node.childForFieldName("body");
    if (body) {
      for (const child of body.namedChildren) {
        registerScopeDeclaration(child, inner, ctx);
      }
      for (const name of inner.declaredSymbols) ctx.userClassMembers.add(name);
      visitNode(body, inner, ctx);
    }
    return;
  }

  if (node.type === "using_declaration") {
    // Do not flag `using std::sort;` unless it's actually referenced, OR wait:
    // if someone writes `using std::sort;`, checking references handles calls; skip subtree
    // so `using std::sort;` itself is not treated as a call if unused? Actually,
    // `using std::sort;` brings `std::sort` into scope. Skipping subtree avoids flagging
    // unused `using` while still catching `sort(...)` calls via `usingTargets`.
    return;
  }

  if (node.type === "namespace_alias_definition") {
    return;
  }

  if (node.type === "declaration") {
    const typeNode = node.childForFieldName("type");
    if (typeNode) visitNode(typeNode, scope, ctx);
    const value = node.childForFieldName("value");
    for (const child of node.namedChildren) {
      if (child.id === typeNode?.id) continue;
      if (child.id === value?.id) {
        visitNode(child, scope, ctx);
      } else if (child.type === "init_declarator") {
        const init = child.childForFieldName("value");
        const decl = child.childForFieldName("declarator");
        // In a structured binding the initializer is evaluated before the names bind.
        const binding =
          decl?.type === "structured_binding_declarator" ||
          (decl?.type === "reference_declarator" &&
            decl.namedChildren.some(
              (c) => c.type === "structured_binding_declarator",
            ));
        if (!binding) declare(child, scope);
        if (init) visitNode(init, scope, ctx);
        if (binding) declare(child, scope);
      } else {
        declare(child, scope);
        if (child.type === "function_declarator") {
          const params = child.childForFieldName("parameters");
          if (params) visitNode(params, scope, ctx);
        }
      }
    }
    return;
  }

  if (node.type === "type_definition" || node.type === "alias_declaration") {
    const typeNode = node.childForFieldName("type");
    if (typeNode) visitNode(typeNode, scope, ctx);
    return;
  }

  if (node.type === "qualified_identifier") {
    const parts = flattenQualified(node);
    checkQualifiedAgainstBans(parts, line, scope, ctx);
    // Visit template arguments if the leaf is a template_type (e.g. std::vector<std::string>)
    const nameNode = node.childForFieldName("name");
    if (nameNode) {
      let leaf: ParserType.SyntaxNode | null = nameNode;
      while (leaf && leaf.type === "qualified_identifier") {
        leaf = leaf.childForFieldName("name");
      }
      if (leaf && leaf.type === "template_type") {
        const args = leaf.childForFieldName("arguments");
        if (args) visitNode(args, scope, ctx);
      }
    }
    return;
  }

  if (node.type === "template_type") {
    const nameNode = node.childForFieldName("name");
    if (nameNode) visitNode(nameNode, scope, ctx);
    const args = node.childForFieldName("arguments");
    if (args) visitNode(args, scope, ctx);
    return;
  }

  if (node.type === "field_expression") {
    const arg = node.childForFieldName("argument");
    if (arg) visitNode(arg, scope, ctx);
    const field = node.childForFieldName("field");
    if (field && ctx.specs.unqualified.has(field.text)) {
      if (!ctx.userClassMembers.has(field.text)) {
        recordLine(ctx, field.startPosition.row + 1);
      }
    }
    return;
  }

  if (node.type === "identifier" || node.type === "type_identifier") {
    if (ctx.macros.has(node.text)) {
      expandAndCheckMacroNode(node, scope, ctx);
    }
    checkIdentifierAgainstBans(node.text, line, scope, ctx);
    return;
  }

  visitChildren(node, scope, ctx);
}

/**
 * Evaluates a single ban-list constraint against C++ source code using tree-sitter
 * syntax analysis, lexical scope tracking and invoked-macro expansion.
 */
export async function checkBanList(
  sourceCode: string,
  constraint: Constraint,
): Promise<ConstraintResult> {
  const specs = parseBannedSpecs(constraint.bannedNames);
  if (
    specs.keywords.size === 0 &&
    specs.qualified.size === 0 &&
    specs.unqualified.size === 0
  ) {
    return {
      constraintCode: constraint.code,
      verdict: "pass",
      decidedBy: "hard_rule",
      evidence: [],
      modelCall: null,
    };
  }

  const lines = sourceCode.split("\n");
  const macros = extractMacros(lines);
  const parser = await getCppParser();
  const tree = parser.parse(sourceCode);
  const matchedLines = new Set<number>();

  try {
    const ctx: AnalysisContext = {
      specs,
      macros,
      sourceCode,
      parser,
      userClassMembers: new Set(),
      matchedLines,
      attributionLines: null,
      budget: { expandedChars: 0, visitedNodes: 0 },
    };
    const rootScope = createScope(null);
    visitNode(tree.rootNode, rootScope, ctx);
  } catch (error) {
    if (!(error instanceof RuleBudgetExceeded)) throw error;
    return {
      constraintCode: constraint.code,
      verdict: "unsure",
      decidedBy: "fallback",
      reason: "rule_error",
      evidence: [],
      modelCall: null,
    };
  } finally {
    tree.delete();
  }

  if (matchedLines.size === 0) {
    return {
      constraintCode: constraint.code,
      verdict: "pass",
      decidedBy: "hard_rule",
      evidence: [],
      modelCall: null,
    };
  }

  const evidenceList: EvidenceLine[] = [...matchedLines]
    .sort((a, b) => a - b)
    .filter((lineNum) => lineNum >= 1 && lineNum <= lines.length)
    .map((lineNum) => ({
      line: lineNum,
      text: lines[lineNum - 1]!,
    }));

  if (evidenceList.length === 0) {
    return {
      constraintCode: constraint.code,
      verdict: "pass",
      decidedBy: "hard_rule",
      evidence: [],
      modelCall: null,
    };
  }

  const [first, ...rest] = evidenceList;
  return {
    constraintCode: constraint.code,
    verdict: "violation",
    decidedBy: "hard_rule",
    evidence: [first!, ...rest],
    modelCall: null,
  };
}
