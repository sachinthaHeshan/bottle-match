import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

/** Text assets worth precompressing. Images and audio are already compressed. */
const COMPRESSIBLE = /\.(js|mjs|css|html|svg|json|map)$/;

const SDK_SCRIPT_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

/**
 * Injects the CrazyGames SDK script tag, which cannot be bundled because it is
 * served from their CDN. Deliberately left out of the single-file build: that
 * artifact exists to be self-contained, and a script tag would have it reach
 * for a third-party host everywhere except CrazyGames itself. The wrapper's
 * environment guard turns every SDK call into a no-op when the tag is absent.
 */
function crazyGamesSdk(): Plugin {
  return {
    name: 'crazygames-sdk',
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          attrs: { src: SDK_SCRIPT_URL },
          injectTo: 'head-prepend' as const,
        },
      ];
    },
  };
}

/**
 * Writes a .br and .gz beside every text asset so a static host can serve them
 * directly (nginx gzip_static/brotli_static, Netlify, Cloudflare, …) instead of
 * compressing on every request. Hosts that ignore them just serve the original.
 */
function precompress(): Plugin {
  let outDir = 'dist';
  return {
    name: 'precompress',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const walk = (dir: string): string[] =>
        readdirSync(dir).flatMap((entry) => {
          const path = join(dir, entry);
          return statSync(path).isDirectory() ? walk(path) : [path];
        });

      for (const file of walk(outDir)) {
        if (!COMPRESSIBLE.test(file)) {
          continue;
        }
        const raw = readFileSync(file);
        writeFileSync(
          `${file}.br`,
          brotliCompressSync(raw, {
            params: {
              [constants.BROTLI_PARAM_QUALITY]: 11,
              [constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
            },
          }),
        );
        writeFileSync(`${file}.gz`, gzipSync(raw, { level: 9 }));
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    // Every image and sound reaches the bundle through an ES import in
    // src/game/assets.ts, so there is nothing to copy verbatim. Leaving this on
    // would ship a second, uncompressed copy of the whole asset set.
    publicDir: false,
    plugins: single
      ? [viteSingleFile(), precompress()]
      : [crazyGamesSdk(), precompress()],
    build: single
      ? {
          outDir: 'dist-single',
          // Inline every image and sound as a data URI.
          assetsInlineLimit: () => true,
          chunkSizeWarningLimit: 100_000,
          target: 'es2022',
        }
      : {
          target: 'es2022',
          // Phaser never changes between app edits; keeping it in its own chunk
          // means a code change only invalidates the small app bundle.
          rollupOptions: {
            output: {
              manualChunks: (id: string) =>
                id.includes('node_modules/phaser') ? 'phaser' : undefined,
            },
          },
          // Phaser alone is ~1.1 MB minified and cannot be split further.
          chunkSizeWarningLimit: 1_600,
        },
    test: {
      environment: 'node',
    },
  };
});
