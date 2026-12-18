// Optional parity suite. Keep the standard frontend tests Python-free.
const { spawnSync } = require('node:child_process')
const run = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'tests/limits.test.ts', 'tests/readiness.test.ts'],
  {
    stdio: 'inherit',
    env: { ...process.env, KEYSHIFT_PARITY: '1' },
  },
)
process.exitCode = run.status ?? 2
