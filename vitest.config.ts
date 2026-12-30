import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'i18n' } },
  resolve: { alias: { i18n: fileURLToPath(new URL('./src/i18n', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts'] },
})
