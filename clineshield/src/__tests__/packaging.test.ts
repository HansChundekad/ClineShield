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

  it('keeps tsc as a type check only', () => {
    expect(pkg.scripts.typecheck).toBe('tsc --noEmit -p ./');
  });

  it('keeps node_modules and source maps out of the VSIX', () => {
    expect(lines).toContain('node_modules/**');
    expect(lines).toContain('**/*.map');
  });

  describe('built output', () => {
    beforeAll(() => {
      require('child_process').execSync('npm run compile', { cwd: root, stdio: 'pipe' });
    }, 60_000);

    it('dist holds only extension.js', () => {
      expect(fs.readdirSync(path.join(root, 'dist'))).toEqual(['extension.js']);
    });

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
