// Vercel serverless function for "Ask Dig Once" (same core as the local server).
// Set ANTHROPIC_API_KEY in the Vercel project's environment variables for AI answers; without it,
// the chat answers offline from the same tools.
import { handle } from '../server/core.mjs'

export default async function handler(req, res) {
  let raw = ''
  if (req.method === 'POST') raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
  const [code, body] = await handle(req.method, (req.url ?? '').split('?')[0], raw)
  res.status(code).json(body)
}
