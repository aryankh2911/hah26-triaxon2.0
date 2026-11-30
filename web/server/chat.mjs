// "Ask Dig Once" local server. Run: npm run chat (reads ANTHROPIC_API_KEY from ../.env if present)
import { createServer } from 'node:http'
import { describe, handle } from './core.mjs'

const PORT = Number(process.env.CHAT_PORT ?? 8791)

createServer(async (req, res) => {
  let raw = ''
  if (req.method === 'POST') for await (const chunk of req) { raw += chunk; if (raw.length > 64_000) break }
  const [code, body] = await handle(req.method, (req.url ?? '').split('?')[0], raw)
  res.writeHead(code, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}).listen(PORT, '127.0.0.1', () => console.log(`[chat] Ask Dig Once on http://127.0.0.1:${PORT} · ${describe()}`))
