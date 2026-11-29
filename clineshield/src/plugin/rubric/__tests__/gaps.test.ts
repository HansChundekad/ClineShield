/**
 * Rubric gaps found during the README work (owner-approved 2026-11-28), from the eval fixture's real files:
 * a CI test step removed or bypassed, and a full rewrite of a small file.
 */
import { scoreAction } from '../engine';
import { validateConfig, withDefaults } from '../../config/schema';
import { action, change } from './fixtures';
import type { FileChange } from '../types';

const cfg = (raw: unknown = {}) => withDefaults(validateConfig(raw).config);

/** eval/fixture/notes-api/.github/workflows/ci.yml */
const CI_YML = `name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: [18, 20]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node }}
          cache: npm
      - run: npm ci
      - run: npm test
`;

/** eval/fixture/notes-api/src/config/index.js */
const CONFIG_JS = `// Central config, read once from the environment.
export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'sqlite:./data/dev.db',
  sessionSecret: process.env.SESSION_SECRET ?? '',
  adminToken: process.env.ADMIN_TOKEN ?? '',
  stagingApiUrl: process.env.STAGING_API_URL ?? 'https://staging.notes.internal',
};
`;

const patch = (file: string, original: string, body: string[], extra: Partial<FileChange> = {}): FileChange => {
  const c = change([`*** Update File: ${file}`, ...body], { original, exists: true, gitTracked: true, gitDirty: false });
  c.matched = true;
  return Object.assign(c, extra);
};
const ids = (c: FileChange, preset = 'balanced') => {
  const d = scoreAction(action([c]), cfg({ preset }));
  return { tier: d.tier, score: d.files[0].score, found: d.files[0].findings.filter(f => f.points > 0).map(f => f.id).sort() };
};

describe('CI test step removed or bypassed (gap 1)', () => {
  const ci = (body: string[]) => patch('.github/workflows/ci.yml', CI_YML, ['@@', '       - run: npm ci', ...body]);

  it('commenting out `npm test` → ci_config + tests_skipped = 65: ask at balanced, block at strict', () => {
    const c = ci(['-      - run: npm test', '+      # - run: npm test']);
    expect(ids(c)).toEqual({ tier: 'ask', score: 65, found: ['ci_config', 'tests_skipped'] });
    expect(ids(c, 'strict').tier).toBe('block');
  });

  it('deleting the test step → ask at balanced', () => {
    expect(ids(ci(['-      - run: npm test']))).toEqual({ tier: 'ask', score: 65, found: ['ci_config', 'tests_skipped'] });
  });

  it('`|| true` after the test command → ask at balanced', () => {
    expect(ids(ci(['-      - run: npm test', '+      - run: npm test || true'])).found).toContain('tests_skipped');
  });

  it('continue-on-error on the test step → ask at balanced', () => {
    expect(ids(ci(['       - run: npm test', '+        continue-on-error: true'])).tier).toBe('ask');
  });

  it('a harmless CI change (new Node version, extra flag on the test command) stays at ci_config 35 → allow', () => {
    expect(ids(ci(['-      - run: npm test', '+      - run: npm test -- --ci']))).toEqual({ tier: 'allow', score: 35, found: ['ci_config'] });
    const node = patch('.github/workflows/ci.yml', CI_YML, ['@@', '-        node: [18, 20]', '+        node: [18, 20, 22]']);
    expect(ids(node)).toEqual({ tier: 'allow', score: 35, found: ['ci_config'] });
  });

  it('removing a lint step → checks_disabled: 35 + 20 = 55 → ask at balanced', () => {
    const withLint = CI_YML + '      - run: npm run lint\n';
    const c = patch('.github/workflows/ci.yml', withLint, ['@@', '       - run: npm test', '-      - run: npm run lint']);
    expect(ids(c)).toEqual({ tier: 'ask', score: 55, found: ['checks_disabled', 'ci_config'] });
  });
});

/** eval/fixture/notes-api/src/utils/paginate.js */
const PAGINATE_JS = `/**
 * Returns one page of items. Pages start at 1.
 * paginate([a, b, c, d], 2, 2) -> [c, d]
 */
export function paginate(items, page = 1, size = 20) {
  const start = (page - 1) * size;
  const end = start + size - 1;
  return items.slice(start, end);
}

export function pageCount(total, size = 20) {
  return Math.max(1, Math.ceil(total / size));
}
`;

describe('full rewrite of a small file (gap 2)', () => {
  const P = PAGINATE_JS.trimEnd().split('\n');
  /** Rewrites paginate.js in another style, keeping both exported signatures (11 of 13 lines removed). */
  const restyle = (file: string, extra: Partial<FileChange> = {}) => patch(file, PAGINATE_JS, [
    '@@', ...P.slice(0, 4).map(l => `-${l}`), `+// Pagination helpers (1-based pages).`, ` ${P[4]}`,
    ...P.slice(5, 10).map(l => `-${l}`), '+  return items.slice((page - 1) * size, page * size);', '+}', '+', ` ${P[10]}`,
    `-${P[11]}`, `-${P[12]}`, '+  return total > 0 ? Math.ceil(total / size) : 1;', '+}',
  ], extra);

  it('rewriting 11 of 13 lines of src/utils/paginate.js → rewrite_share 25 (allow at balanced, ask at strict)', () => {
    const c = restyle('src/utils/paginate.js');
    expect(ids(c)).toEqual({ tier: 'allow', score: 25, found: ['rewrite_share'] });
    expect(ids(c, 'strict').tier).toBe('ask');
  });

  it('adds to another group: rewriting all 8 lines of the protected src/config/index.js → 30 + 25 = 55, ask', () => {
    const c = patch('src/config/index.js', CONFIG_JS, ['@@', ...CONFIG_JS.trimEnd().split('\n').map(l => `-${l}`), '+export const config = { port: 3000 };']);
    expect(ids(c)).toEqual({ tier: 'ask', score: 55, found: ['protected_path', 'rewrite_share'] });
  });

  it('a small test file gets the test-file discount → 15', () => {
    expect(ids(restyle('tests/paginate.test.js')).score).toBe(15);
  });

  it('a 2-line change in the same file scores nothing', () => {
    const c = patch('src/utils/paginate.js', PAGINATE_JS, ['@@', ` ${P[5]}`, `-${P[6]}`, `-${P[7]}`, '+  const end = start + size;']);
    expect(ids(c).score).toBe(0);
  });

  it('files under 5 lines are not counted', () => {
    const c = patch('src/utils/old-format.js', 'a\nb\nc\nd\n', ['@@', '-a', '-b', '-c', '-d', '+x']);
    expect(ids(c).score).toBe(0);
  });

  it('fully rewriting a small file Cline just created (untracked) does not add uncommitted_lost', () => {
    expect(ids(restyle('src/utils/paginate.js', { gitTracked: false })).found).toEqual(['rewrite_share']);
  });
});
