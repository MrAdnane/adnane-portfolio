import { defineConfig } from 'vitest/config';

// Frontend tests only; backend has its own suite (npm --prefix backend test).
export default defineConfig({
  test: { include: ['tests/**/*.test.{ts,tsx}'] },
});
