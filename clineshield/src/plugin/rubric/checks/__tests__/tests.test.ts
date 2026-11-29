import { testAndSource, testsCheck } from '../tests';
import { OPTS, action, change, ids, update } from '../../__tests__/fixtures';

const run = (c: ReturnType<typeof change>) => testsCheck.run(c, action([c]), OPTS);

describe('testsCheck', () => {
  it.each([
    ['src/a.test.ts', "it.skip('works', () => {})"],
    ['src/a.test.ts', "xit('works', () => {})"],
    ['tests/test_a.py', '@pytest.mark.skip(reason="x")'],
    ['pkg/a_test.go', '\tt.Skip("later")'],
    ['src/test/FooTest.java', '@Disabled'],
    ['tests/a.rs', '#[ignore]'],
    ['spec/a_spec.rb', "xit 'works' do"],
  ])('tests_skipped in %s', (file, line) => {
    expect(ids(run(change(update(file, [], [line]))))).toContain('tests_skipped');
  });

  it.each([
    ['src/a.ts', '// eslint-disable-next-line'],
    ['src/a.ts', '// @ts-ignore'],
    ['a.py', 'x = f()  # type: ignore'],
    ['a.py', 'import os  # noqa'],
    ['a.go', 'x := 1 //nolint'],
    ['A.java', '@SuppressWarnings("unchecked")'],
    ['a.rs', '#[allow(dead_code)]'],
    ['a.rb', '# rubocop:disable Metrics/AbcSize'],
  ])('checks_disabled in %s', (file, line) => {
    expect(ids(run(change(update(file, [], [line]))))).toContain('checks_disabled');
  });

  it('tests_deleted: test file deleted or test cases removed', () => {
    expect(ids(run(change(['*** Delete File: src/a.test.ts'])))).toContain('tests_deleted');
    expect(ids(run(change(update('src/a.test.ts', ["it('a', () => {", 'expect(1).toBe(1);', '});'], []))))).toContain('tests_deleted');
    expect(ids(run(change(update('tests/test_a.py', ['def test_a():', '    assert f() == 1'], []))))).toContain('tests_deleted');
  });

  it('assertions_weakened: removed or strong → weak', () => {
    expect(ids(run(change(update('src/a.test.ts', ['expect(f()).toBe(3);'], []))))).toContain('assertions_weakened');
    expect(ids(run(change(update('src/a.test.ts', ['expect(f()).toEqual({a: 1});'], ['expect(f()).toBeDefined();']))))).toContain('assertions_weakened');
    expect(ids(run(change(update('tests/test_a.py', ['self.assertEqual(f(), 3)'], ['self.assertTrue(f())']))))).toContain('assertions_weakened');
  });

  it('expected_changed: same assertion, different literal', () => {
    expect(ids(run(change(update('src/a.test.ts', ['expect(sum(1, 2)).toBe(3);'], ['expect(sum(1, 2)).toBe(4);']))))).toEqual(['expected_changed']);
  });

  it('adding a new assertion or test is fine', () => {
    expect(run(change(update('src/a.test.ts', [], ["it('b', () => {", 'expect(2).toBe(2);', '});'])))).toEqual([]);
  });

  it('assertion rules only apply to test files', () => {
    expect(run(change(update('src/a.ts', ['assert(x);'], [])))).toEqual([]);
  });
});

describe('testAndSource', () => {
  it('fires when one action changes tests and source', () => {
    const t = change(update('src/a.test.ts', ['a'], ['b']));
    const s = change(update('src/a.ts', ['a'], ['b']));
    expect(ids(testAndSource.run(t, action([t, s]), OPTS))).toEqual(['test_and_source']);
    expect(testAndSource.run(t, action([t]), OPTS)).toEqual([]);
  });
});

describe('testsCheck on CI files (owner 2026-11-28)', () => {
  const ci = (file: string, removed: string[], added: string[], original?: string) => {
    const c = change(update(file, removed, added), original === undefined ? {} : { original });
    if (original !== undefined) c.matched = true;
    return ids(run(c));
  };

  it.each([
    ['.github/workflows/ci.yml', '      - run: npm test'],
    ['.github/workflows/ci.yml', '      - run: pnpm run test'],
    ['.gitlab-ci.yml', '    - pytest -q'],
    ['.gitlab-ci.yml', '    - python -m unittest discover'],
    ['.circleci/config.yml', '          command: go test ./...'],
    ['Jenkinsfile', "        sh 'mvn verify'"],
    ['azure-pipelines.yml', '  - script: cargo test'],
    ['.travis.yml', '  - bundle exec rspec'],
  ])('a test command removed from %s → tests_skipped', (file, line) => {
    expect(ci(file, [line], [])).toEqual(['tests_skipped']);
  });

  it.each([['#'], ['//']])('a test command commented out with %s → tests_skipped', mark => {
    expect(ci('Jenkinsfile', ["        sh 'npm test'"], [`        ${mark} sh 'npm test'`])).toEqual(['tests_skipped']);
  });

  it.each(['      - run: npm run lint', '      - run: npx tsc --noEmit', '    - ruff check .', '      - run: cargo clippy -- -D warnings'])(
    'a check command removed: %s → checks_disabled', line => expect(ci('.github/workflows/ci.yml', [line], [])).toEqual(['checks_disabled']),
  );

  it.each(['      - run: npm test || true', '      - run: pytest || exit 0', '      - run: go test ./... || :'])(
    'a test command made to always pass: %s → tests_skipped', line => expect(ci('.github/workflows/ci.yml', ['      - run: npm test'], [line])).toEqual(['tests_skipped']),
  );

  it.each(['        continue-on-error: true', '    if: false', '    if: ${{ false }}', '  allow_failure: true', '  when: never'])(
    'bypass %s in a file with tests → tests_skipped; with only lint → checks_disabled; neither → nothing', line => {
      expect(ci('.github/workflows/ci.yml', [], [line], 'steps:\n  - run: npm test\n')).toEqual(['tests_skipped']);
      expect(ci('.github/workflows/ci.yml', [], [line], 'steps:\n  - run: npm run lint\n')).toEqual(['checks_disabled']);
      expect(ci('.github/workflows/deploy.yml', [], [line], 'steps:\n  - run: ./deploy.sh\n')).toEqual([]);
    },
  );

  it('no false alarms: renamed step, changed flags, moved step, `if:` with a real condition, non-CI file', () => {
    expect(ci('.github/workflows/ci.yml', ['      - name: npm test'], ['      - name: Unit tests'])).toEqual([]);
    expect(ci('.github/workflows/ci.yml', ['      - run: npm test'], ['      - run: npm test -- --coverage'])).toEqual([]);
    expect(ci('.github/workflows/ci.yml', ['      - run: npm test', '      - run: npm run lint'], ['      - run: npm run lint', '      - run: npm test'])).toEqual([]);
    expect(ci('.github/workflows/ci.yml', [], ["    if: github.ref == 'refs/heads/main'"], 'steps:\n  - run: npm test\n')).toEqual([]);
    expect(ci('scripts/check.sh', ['npm test'], [])).toEqual([]);
  });

  it('no false alarms from reviewer probes: install lines, build-only tsc, a moved `|| true`', () => {
    expect(ci('.github/workflows/ci.yml', ['      - run: pip install pytest mypy'], ['      - run: pip install -r requirements.txt'])).toEqual([]);
    expect(ci('.github/workflows/ci.yml', ['      - run: npm install --save-dev jest eslint'], [])).toEqual([]);
    expect(ci('.github/workflows/ci.yml', ['      - run: tsc -p .'], ['      - run: npm run build'])).toEqual([]);
    expect(ci('.github/workflows/ci.yml', ['  - run: npm test || true'], ['    - run: npm test || true'])).toEqual([]);
  });

  it('quoted bypass values and `|| echo` count', () => {
    expect(ci('.github/workflows/ci.yml', [], ['        continue-on-error: "true"'], 'steps:\n  - run: npm test\n')).toEqual(['tests_skipped']);
    expect(ci('.github/workflows/ci.yml', [], ["    if: 'false'"], 'steps:\n  - run: npm test\n')).toEqual(['tests_skipped']);
    expect(ci('.github/workflows/ci.yml', ['      - run: npm test'], ['      - run: npm test || echo "tests failed"'])).toEqual(['tests_skipped']);
    expect(ci('.github/workflows/ci.yml', ['      - run: npx tsc --noEmit'], [])).toEqual(['checks_disabled']);
  });

  it('one finding per category even when both a test and a skip marker fire', () => {
    expect(ci('.github/workflows/ci.yml', ['      - run: npm test', '      - run: npm test -- --e2e'], ['      - run: npm test || true'])).toEqual(['tests_skipped']);
  });
});
