import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Bot, Sparkles } from 'lucide-react'

interface Msg { role: 'user' | 'assistant'; content: string; tools?: string[]; note?: string }

const SAMPLES = [
  'What is being dug near Kurla in January?',
  'Which roads in Mankhurd are in BMC tenders, and does it flood there?',
  'Why is LBS Marg dug so many times?',
  'Can MGL dig 90 Feet Road from 2 April for 30 days?',
  'माझ्या भागात, अंधेरी पूर्वमध्ये खोदकाम कुठे आहे?',
  'सांताक्रूज़ ईस्ट में कौन-सी सड़कें खोदी जा रही हैं?',
]
const TOOL_LABEL: Record<string, string> = { find_digs_near: 'searched digs nearby', explain_clash: 'read the clash', check_permit: 'ran the permit check', season_stats: 'read season totals' }

/** "Ask Dig Once": chat over the dig-once data (web/server/chat.mjs). */
export function AskPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<'ai' | 'offline' | 'down' | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/chat/health').then((r) => r.json()).then((h) => setMode(h.ai ? 'ai' : 'offline')).catch(() => setMode('down'))
  }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs, busy])

  const send = async (text: string) => {
    const q = text.trim()
    if (!q || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: q }]
    setMsgs(next); setDraft(''); setBusy(true)
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }) })
      const j = await r.json()
      setMode(j.mode === 'ai' ? 'ai' : 'offline')
      setMsgs([...next, { role: 'assistant', content: j.text ?? j.error ?? 'No answer.', tools: j.tools, note: j.note }])
    } catch {
      setMode('down')
      setMsgs([...next, { role: 'assistant', content: 'The chat server isn\'t running. Start it with "npm run chat" in web/ (or "npm run dev:full").' }])
    } finally { setBusy(false) }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line-soft px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="text-[20px] font-bold text-ink">Ask Dig Once</div>
          <span className={`flex items-center gap-1.5 rounded-[2px] border px-1.5 py-0.5 text-[9.5px] font-semibold tracking-[0.12em] ${mode === 'ai' ? 'border-accent/40 text-accent' : mode === 'down' ? 'border-transit/40 text-transit' : 'border-line text-ink-3'}`}>
            {mode === 'ai' ? <><Sparkles size={10} /> CLAUDE</> : mode === 'down' ? 'SERVER OFF' : 'OFFLINE ANSWERS'}
          </span>
        </div>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-2">Ask about digs near your street, why a road keeps getting dug, or whether a permit should be signed. English, मराठी or हिंदी.</p>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-3">
        {msgs.length === 0 && (
          <div className="flex flex-col gap-1.5">
            {SAMPLES.map((s) => (
              <button key={s} onClick={() => send(s)} className="rounded-[3px] border border-line bg-panel-2 px-3 py-2 text-left text-[12.5px] text-ink-2 hover:border-kerb hover:text-ink">{s}</button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-3">
          {msgs.map((m, i) => m.role === 'user' ? (
            <div key={i} className="ml-8 self-end rounded-[10px_10px_2px_10px] bg-paint px-3 py-2 text-[13px] text-bg">{m.content}</div>
          ) : (
            <div key={i} className="mr-4 anim-fade-up">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-ink-3"><Bot size={11} /> DIG ONCE{m.tools?.length ? <span className="font-normal normal-case tracking-normal">· {[...new Set(m.tools)].map((t) => TOOL_LABEL[t] ?? t).join(', ')}</span> : null}</div>
              <div className="mt-1 whitespace-pre-wrap rounded-[2px_10px_10px_10px] border border-line bg-panel-2 px-3 py-2 text-[13px] leading-relaxed text-ink">{m.content}</div>
              {m.note && <div className="mt-1 text-[10.5px] text-ink-3">{m.note}</div>}
            </div>
          ))}
          {busy && <div className="flex gap-1 px-1" aria-label="Thinking"><i className="h-1.5 w-1.5 rounded-full bg-kerb live-dot" /><i className="h-1.5 w-1.5 rounded-full bg-kerb live-dot [animation-delay:.2s]" /><i className="h-1.5 w-1.5 rounded-full bg-kerb live-dot [animation-delay:.4s]" /></div>}
          <div ref={end} />
        </div>
      </div>
      <form className="flex gap-2 border-t border-line px-3 py-3" onSubmit={(e) => { e.preventDefault(); send(draft) }}>
        <label className="sr-only" htmlFor="ask-input">Your question</label>
        <input id="ask-input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Is anyone digging outside Kurla station?" className="min-w-0 flex-1 rounded-[3px] border border-line bg-bg px-3 py-2 text-[13px] text-ink placeholder:text-ink-3 focus:border-kerb focus:outline-none" />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Ask" className="grid h-[38px] w-[38px] place-items-center rounded-[3px] bg-kerb text-bg disabled:opacity-40"><ArrowUp size={16} /></button>
      </form>
    </div>
  )
}
