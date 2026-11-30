/**
 * The sidebar loads src/sidebar/metrics.html at runtime, so a packaged VSIX
 * must include it even though .vscodeignore excludes src/**.
 */
import * as fs from 'fs';
import * as path from 'path';

const lines = fs.readFileSync(path.join(__dirname, '..', '..', '.vscodeignore'), 'utf-8').split('\n').map(l => l.trim());

describe('.vscodeignore', () => {
  it('re-includes the sidebar webview after excluding src/**', () => {
    const exclude = lines.indexOf('src/**');
    const include = lines.indexOf('!src/sidebar/metrics.html');
    expect(include).toBeGreaterThan(exclude);
  });

  it('no longer lists the removed 1.x hooks folder', () => {
    expect(lines).not.toContain('!hooks/**');
  });
});

const root = path.join(__dirname, '..', '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));

describe('bundle', () => {
  it('compile cleans dist and bundles the extension with esbuild, vscode external', () => {
    const compile: string = pkg.scripts.compile;
    expect(compile).toMatch(/rmSync\('dist'/);
    expect(compile).toContain(
      'esbuild src/extension.ts --bundle --platform=node --format=cjs --external:vscode --outfile=dist/extension.js',
    );
    expect(compile.indexOf('rmSync')).toBeLessThan(compile.indexOf('esbuild'));
  });

  it('compile and watch target the Node of the oldest supported VS Code (1.109 ships Node 22)', () => {
    expect(pkg.engines.vscode).toBe('^1.109.0');
    expect(pkg.scripts.compile).toContain('--target=node22');
    expect(pkg.scripts.watch).toContain('--target=node22');
  });

  it('keeps tsc as a type check only', () => {
    expect(pkg.scripts.typecheck).toBe('tsc --noEmit -p ./');
  });

  it('type-checks before every package (esbuild does not)', () => {
    expect(pkg.scripts['vscode:prepublish']).toBe('npm run typecheck && npm run compile');
  });

  it('CI runs the type check', () => {
    const ci = fs.readFileSync(path.join(root, '..', '.github', 'workflows', 'ci.yml'), 'utf-8');
    expect(ci).toMatch(/- run: npm run typecheck/);
  });

  it('keeps node_modules and source maps out of the VSIX', () => {
    expect(lines).toContain('node_modules/**');
    expect(lines).toContain('**/*.map');
  });

  describe('built output', () => {
    beforeAll(() => {
      require('child_process').execSync('npm run compile', { cwd: root, stdio: 'pipe' });
    }, 60_000);

    it('the VSIX ships only the bundle, the webview and the listing files, even with a stray source map in dist', () => {
      const map = path.join(root, 'dist', 'extension.js.map');
      fs.writeFileSync(map, '{}'); // what `npm run watch` leaves behind
      try {
        const out: string = require('child_process').execSync('npx vsce ls', { cwd: root, encoding: 'utf-8' });
        expect(out.split('\n').map(l => l.trim()).filter(Boolean).sort()).toEqual([
          'CHANGELOG.md', 'LICENSE', 'README.md', 'dist/extension.js', 'images/icon-128.png', 'images/shield.svg',
          'package.json', 'src/sidebar/metrics.html',
        ]);
      } finally {
        fs.rmSync(map, { force: true });
      }
    }, 60_000);

    it('requires nothing but vscode and Node built-ins', () => {
      const text = fs.readFileSync(path.join(root, 'dist', 'extension.js'), 'utf-8');
      const required = [...text.matchAll(/require\(["']([^"']+)["']\)/g)].map(m => m[1]);
      const builtins: readonly string[] = require('module').builtinModules;
      const foreign = required.filter(r => r !== 'vscode' && !builtins.includes(r.replace(/^node:/, '')));
      expect(foreign).toEqual([]);
    });

    it('loads outside the repo with only vscode provided and exports activate/deactivate', () => {
      jest.isolateModules(() => {
        jest.doMock('vscode', () => require('./vscodeMock'), { virtual: true });
        // Copy outside the repo so node_modules and sibling files cannot be resolved.
        const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cs-bundle-'));
        fs.copyFileSync(path.join(root, 'dist', 'extension.js'), path.join(dir, 'extension.js'));
        const ext = require(path.join(dir, 'extension.js'));
        expect(typeof ext.activate).toBe('function');
        expect(typeof ext.deactivate).toBe('function');
      });
    });
  });
});

describe('manifest', () => {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(root, '..', 'package.json'), 'utf-8'));

  it('extension and plugin manifests are both 2.0.1', () => {
    expect(pkg.version).toBe('2.0.1');
    expect(rootPkg.version).toBe('2.0.1');
  });

  it('does not ship the Generate Test Metrics dev command', () => {
    const ids = (pkg.contributes.commands as { command: string }[]).map(c => c.command);
    expect(ids).not.toContain('clineshield.generateTestMetrics');
    expect(fs.readFileSync(path.join(root, 'src', 'extension.ts'), 'utf-8')).not.toContain('generateTestMetrics');
  });

  it('has the Marketplace listing fields', () => {
    expect(pkg.publisher).toBe('clineshield');
    expect(pkg.icon).toBe('images/icon-128.png');
    expect(fs.existsSync(path.join(root, pkg.icon))).toBe(true);
    expect(pkg.license).toBe('MIT');
    expect(pkg.repository.url).toBe('https://github.com/HansChundekad/ClineShield');
    expect(pkg.bugs.url).toBe('https://github.com/HansChundekad/ClineShield/issues');
    expect(pkg.homepage).toBe('https://github.com/HansChundekad/ClineShield#readme');
    expect(pkg.categories).toContain('AI');
    expect(pkg.keywords).toContain('cline');
    expect(['dark', 'light']).toContain(pkg.galleryBanner.theme);
  });

  it('has a CHANGELOG with 2.0.1 and 2.0.0 entries', () => {
    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf-8');
    expect(changelog).toMatch(/^## 2\.0\.1/m);
    expect(changelog).toMatch(/^## 2\.0\.0/m);
  });
});
