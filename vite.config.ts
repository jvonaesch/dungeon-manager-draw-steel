/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The Dungeon Manager checkout (`host/`, see README.md): tests and type checks run against its real code. The built
// bundle does not contain it: `@dungeon-manager/host`, `react` and `react/jsx-runtime` are read from
// `globalThis.DungeonManagerHost` at run time.
const host = fileURLToPath(new URL('./host/src', import.meta.url));
const mine = (p: string) => fileURLToPath(new URL(`./node_modules/${p}`, import.meta.url));

export default defineConfig(({ mode }) => {
  const testing = mode === 'test';
  return {
    resolve: testing
      ? {
          alias: [
            { find: '@dungeon-manager/host', replacement: `${host}/extensions/external/hostApi.ts` },
            { find: '@host', replacement: host },
            // One copy of React and zustand for the extension and the host's code.
            { find: /^react$/, replacement: mine('react') },
            { find: /^react\/(.*)$/, replacement: `${mine('react')}/$1` },
            { find: /^react-dom(\/.*)?$/, replacement: `${mine('react-dom')}$1` },
            { find: /^zustand(\/.*)?$/, replacement: `${mine('zustand')}$1` },
          ],
        }
      : undefined,
    build: {
      lib: {
        entry: 'src/index.ts',
        formats: ['iife'] as const,
        // The app runs the bundle and reads `DungeonManagerExtension.default`.
        name: 'DungeonManagerExtension',
        fileName: () => 'extension.js',
      },
      rollupOptions: {
        external: ['react', 'react/jsx-runtime', '@dungeon-manager/host'],
        output: {
          exports: 'named' as const,
          globals: {
            react: 'DungeonManagerHost.react',
            'react/jsx-runtime': 'DungeonManagerHost.jsxRuntime',
            '@dungeon-manager/host': 'DungeonManagerHost',
          },
        },
      },
      cssCodeSplit: false,
      minify: false,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      include: ['src/**/*.test.{ts,tsx}'],
      server: { deps: { inline: [/host\/src/] } },
    },
  };
});
