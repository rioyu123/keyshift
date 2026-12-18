// Local or CI verification. No Friendbot, no Horizon and no wallet.
const { spawnSync } = require('node:child_process')
function check(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error) console.error(result.error.message)
  if (result.status !== 0) process.exit(result.status ?? 2)
}
for (const name of ['build', 'test', 'parity']) {
  check(process.execPath, [process.env.npm_execpath, 'run', name])
}
for (const args of [
  ['-m', 'unittest', 'discover', '-s', 'proof', '-q'],
  ['proof/verify.py'],
  ['proof/verify_handoff.py'],
  ['proof/verify_handoff.py', 'proof/handoff-release.json'],
  ['proof/review_draft.py', 'proof/draft-example.json'],
  ['proof/review_draft.py', 'proof/swap-example.json'],
]) {
  check(process.env.KEYSHIFT_PYTHON || 'python', ['-B', ...args])
}
