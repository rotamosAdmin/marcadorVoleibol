import { build, type Rollup } from 'vite';
import { describe, expect, it } from 'vitest';

describe('dist/sw.js', () => {
  it('lleva la lista de assets/ de la compilación y los iconos', async () => {
    const result = (await build({ logLevel: 'silent', build: { write: false } })) as Rollup.RollupOutput | Rollup.RollupOutput[];
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((entry) => entry.output);
    const worker = outputs.find((file) => file.fileName === 'sw.js') as Rollup.OutputAsset | undefined;
    expect(worker?.type).toBe('asset');
    const code = String(worker!.source);
    const manifest = JSON.parse(/^self\.__VOLLEYSCORE_BUILD__ = (.*);$/m.exec(code)![1]!) as {
      version: string;
      files: string[];
    };
    const assets = outputs.map((file) => file.fileName).filter((name) => name.startsWith('assets/'));
    expect(assets.some((name) => name.endsWith('.js'))).toBe(true);
    expect(manifest.files.sort()).toEqual([...assets, 'apple-touch-icon.png', 'favicon.png'].sort());
    expect(manifest.version).toMatch(/^[0-9a-f]{12}$/);
    expect(code).toContain("addEventListener('fetch'");
  });
});
