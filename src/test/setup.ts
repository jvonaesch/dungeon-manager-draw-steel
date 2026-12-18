import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

afterEach(() => cleanup());

// jsdom lacks ResizeObserver, which the host's tile layout needs.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// The host's built-in extensions (core, D&D 5e) and this extension, registered as the app does after an import.
beforeAll(async () => {
  await import('@host/extensions');
  const { registerExtension } = await import('@host/systems/registry');
  const { default: extension } = await import('../index');
  registerExtension(extension);
});
