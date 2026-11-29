/**
 * tests.ts
 *
 * Weakening-safety categories with per-language pattern packs
 * (JS/TS, Python, Go, Java/Kotlin, Rust, Ruby).
 */

import { isCiConfig, isTestPath, languageOf, testStem } from '../paths';
import type { Language } from '../paths';
import type { Check, FileChange, RawFinding } from '../types';

type Pack = Record<Language, RegExp>;

const SKIP: Pack = {
  js: /\b(it|test|describe)\.(skip|todo)\s*\(|\bx(it|test|describe)\s*\(/,
  py: /@(pytest\.mark\.skip(if)?|unittest\.skip\w*)|\bpytest\.skip\s*\(/,
  go: /\bt\.Skip(f|Now)?\s*\(/,
  java: /@(Ignore|Disabled)\b/,
  rs: /#\[ignore\]/,
  rb: /^\s*(xit|xdescribe|xcontext)\b|\bskip\s*(\(|['"]|$)/,
};

const DISABLE: Pack = {
  js: /eslint-disable|@ts-(ignore|nocheck|expect-error)/,
  py: /#\s*(noqa|type:\s*ignore|pylint:\s*disable)/,
  go: /\/\/\s*nolint/,
  java: /@SuppressWarnings\b/,
  rs: /#!?\[allow\(/,
  rb: /rubocop:disable/,
};

const TEST_DECL: Pack = {
  js: /\b(it|test)\s*\(\s*['"`]/,
  py: /^\s*(async\s+)?def\s+test_\w*/,
  go: /^func\s+Test\w*\s*\(/,
  java: /@Test\b/,
  rs: /#\[(tokio::)?test\]/,
  rb: /^\s*(it|test)\s+['"]/,
};

const ASSERT: Pack = {
  js: /\bexpect\s*\(|\bassert(\.\w+)?\s*\(/,
  py: /^\s*assert\b|\bself\.assert\w+\s*\(/,
  go: /\b(assert|require)\.\w+\s*\(|\bt\.(Error|Fatal)f?\s*\(/,
  java: /\bassert\w*\s*\(/,
  rs: /\bassert(_eq|_ne)?!\s*\(/,
  rb: /\bexpect\s*\(|\bassert(_\w+)?\b/,
};

const STRONG: Partial<Pack> = {
  js: /\.(toBe|toEqual|toStrictEqual|toThrow\w*|toHaveBeenCalledWith|toMatch\w*)\s*\(/,
  py: /\bassert(Equal|Raises|In|Is|DictEqual|ListEqual)\b|==/,
};
const WEAK: Partial<Pack> = {
  js: /\.(toBeDefined|toBeTruthy|toBeFalsy|not\.toBeNull|not\.toThrow)\s*\(\s*\)|\.toBeGreaterThan(OrEqual)?\s*\(\s*0\s*\)/,
  py: /\bassert(True|IsNotNone|False)\b/,
};

const LANGS_FALLBACK: Language[] = ['js', 'py'];
const packFor = (p: Pack, lang: Language | undefined) => (lang ? [p[lang]] : LANGS_FALLBACK.map(l => p[l]));
const count = (lines: string[], rs: RegExp[]) => lines.filter(l => rs.some(r => r.test(l))).length;
const LITERAL = /(['"`])(?:\\.|(?!\1).)*\1|\b\d+(\.\d+)?\b/g;

/** CI files (owner 2026-11-28): test and lint/type-check commands, and ways to let a step fail or never run. */
const CI_TEST = /\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\b(jest|vitest|mocha|pytest|rspec|tox|nox|phpunit)\b|\bpython3?\s+-m\s+(pytest|unittest)\b|\b(go|cargo|dotnet|mvn|\.\/mvnw|gradle|\.\/gradlew|make|mix|swift)\s+(test|verify|check)\b|\brake\s+(test|spec)\b/;
const CI_CHECK = /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(lint|typecheck|type-check|check-types|tsc)\b|\btsc\b.*--noEmit|\b(eslint|mypy|pyright|ruff|flake8|pylint|golangci-lint|rubocop|biome|stylelint)\b|\bcargo\s+clippy\b|\bgo\s+vet\b|\bprettier\b.*--check/;
const CI_COMMENT = /^\s*(#|\/\/)/;
const CI_STEP_NAME = /^\s*(-\s*)?(name|id):/;
const CI_SWALLOW = /\|\|\s*(true\b|:(?=\s|;|$)|exit\s+0\b|echo\b)|;\s*true\s*$/;
const CI_BYPASS = /^\s*(continue-on-error:\s*(true|"true"|'true')|allow_failure:\s*true|if:\s*(false|"false"|'false'|\$\{\{\s*false\s*\}\})|when:\s*never)\s*(#.*)?$/;
/** Dependency installs and action references name test tools without running them. */
const CI_INSTALL = /\b(install|add|uses:)\b|\bpip3?\s|\bapt(-get)?\s|\bbrew\s/;

/** Active (not commented, not a step name) CI lines matching `r`. */
const ciActive = (l: string) => !CI_COMMENT.test(l) && !CI_STEP_NAME.test(l) && !CI_INSTALL.test(l);
const ciCount = (lines: string[], r: RegExp) => lines.filter(l => ciActive(l) && r.test(l)).length;

function ciWeakening(c: FileChange): RawFinding[] {
  const out: RawFinding[] = [];
  const bypassAdded = c.added.some(l => CI_BYPASS.test(l));
  const fileHas = (r: RegExp) => ciCount([...(c.original ?? '').split('\n'), ...c.added], r) > 0;
  const kinds: Array<[RegExp, RawFinding['category'], string]> = [[CI_TEST, 'tests_skipped', 'test'], [CI_CHECK, 'checks_disabled', 'lint or type-check']];
  for (const [r, category, what] of kinds) {
    const removed = ciCount(c.removed, r) > ciCount(c.added, r);
    const swallow = (ls: string[]) => ls.filter(l => ciActive(l) && r.test(l) && CI_SWALLOW.test(l)).length;
    const swallowed = swallow(c.added) > swallow(c.removed);
    if (removed) out.push({ category, weight: 1, detail: `removes or comments out a CI ${what} step` });
    else if (swallowed) out.push({ category, weight: 1, detail: `lets a CI ${what} step fail without failing the build` });
  }
  if (out.length === 0 && bypassAdded) {
    if (fileHas(CI_TEST)) out.push({ category: 'tests_skipped', weight: 1, detail: 'lets a CI test step fail or never run' });
    else if (fileHas(CI_CHECK)) out.push({ category: 'checks_disabled', weight: 1, detail: 'lets a CI lint or type-check step fail or never run' });
  }
  return out;
}

export const testsCheck: Check = {
  name: 'tests',
  kind: 'signal',
  run(c: FileChange) {
    const out: RawFinding[] = [];
    const lang = languageOf(c.path);
    const add = (category: RawFinding['category'], detail: string) => out.push({ category, weight: 1, detail });

    if (count(c.added, packFor(SKIP, lang)) > 0) add('tests_skipped', 'marks tests as skipped');
    if (count(c.added, packFor(DISABLE, lang)) > 0) add('checks_disabled', 'disables a lint or type check');
    if ([c.path, c.moveTo].some(p => p !== undefined && isCiConfig(p))) {
      for (const f of ciWeakening(c)) if (!out.some(o => o.category === f.category)) out.push(f);
    }
    if (!c.isTest) return out;

    const decl = packFor(TEST_DECL, lang);
    if (c.kind === 'delete') add('tests_deleted', `deletes test file ${c.path}`);
    else if (count(c.removed, decl) > count(c.added, decl)) add('tests_deleted', `removes ${count(c.removed, decl) - count(c.added, decl)} test case(s)`);

    const asserts = packFor(ASSERT, lang);
    let weakened = c.kind !== 'delete' && count(c.removed, asserts) > count(c.added, asserts);
    let expectedChanged = false;
    for (const h of c.hunks) {
      const strong = lang && STRONG[lang];
      const weak = lang && WEAK[lang];
      if (strong && weak && h.removed.some(l => strong.test(l)) && h.added.some(l => weak.test(l))) weakened = true;
      const rem = h.removed.filter(l => asserts.some(r => r.test(l)));
      const addA = h.added.filter(l => asserts.some(r => r.test(l)));
      for (const r of rem) {
        const shape = r.trim().replace(LITERAL, '_');
        if (addA.some(a => a.trim() !== r.trim() && a.trim().replace(LITERAL, '_') === shape)) expectedChanged = true;
      }
    }
    if (weakened) add('assertions_weakened', 'removes or weakens assertions');
    if (expectedChanged) add('expected_changed', 'changes expected values in assertions');
    return out;
  },
};

/** test_and_source after a failed test run: 2 × 15 = 30 by default (owner: noted, never asks alone on balanced). */
export const FAILED_RUN_WEIGHT = 2;

export const testAndSource: Check = {
  name: 'test_and_source',
  kind: 'signal',
  perAction: true,
  run(_c, a) {
    const tests = a.changes.some(c => c.isTest);
    const source = a.changes.some(c => !c.isTest && languageOf(c.path) !== undefined);
    const failed = a.session?.lastTestFailed === true;
    const after = failed ? ', after a failed test run' : '';
    // ④: one finding, bigger after a failed run, so the per-group rule can't drop the extra points on its own.
    const hit = (detail: string): RawFinding[] => [{ category: 'test_and_source', weight: failed ? FAILED_RUN_WEIGHT : 1, detail: detail + after }];
    if (tests && source) return hit('changes tests and source code in one action');
    // ④: Cline's editor tool changes one file per call, so also pair with a matching file edited recently.
    const recent = a.session?.recentEdits() ?? [];
    for (const c of a.changes) {
      if (languageOf(c.path) === undefined) continue;
      const other = recent.find(p => p !== c.path && isTestPath(p) !== c.isTest && languageOf(p) !== undefined && testStem(p) === testStem(c.path));
      if (!other) continue;
      const [src, test] = c.isTest ? [other, c.path] : [c.path, other];
      return hit(`changes ${src} and its test ${test} within 10 minutes`);
    }
    return [];
  },
};
