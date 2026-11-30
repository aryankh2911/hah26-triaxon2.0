// Runs the app (vite) and the "Ask Dig Once" chat server together. Ctrl+C stops both.
import { spawn } from 'node:child_process'

const procs = [
  spawn('npm', ['run', 'chat'], { stdio: 'inherit' }),
  spawn('npm', ['run', 'dev'], { stdio: 'inherit' }),
]
const stop = () => { for (const p of procs) p.kill('SIGTERM'); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
for (const p of procs) p.on('exit', (code) => { if (code) stop() })
