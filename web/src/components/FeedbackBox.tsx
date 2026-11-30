import { useEffect, useState } from 'react'
import { Check, Download, MessageSquareWarning } from 'lucide-react'
import { addFeedback, downloadFeedback, loadFeedback, type FeedbackEntry, type FeedbackTopic } from '../feedback/feedback'

interface Props { h3: string; ward: string; layer: string; time: string }

const TOPICS: [FeedbackTopic, string][] = [['transit', 'Buses / trains'], ['roads', 'Roads / digging'], ['money', 'Money'], ['other', 'Other']]

/** "Is this right?": local ground truth from people who know the area. */
export function FeedbackBox({ h3, ward, layer, time }: Props) {
  const [all, setAll] = useState<FeedbackEntry[]>(() => loadFeedback())
  const [mode, setMode] = useState<'ask' | 'wrong' | 'thanks'>('ask')
  const [topic, setTopic] = useState<FeedbackTopic>('transit')
  const [note, setNote] = useState('')
  useEffect(() => { setMode('ask'); setNote('') }, [h3])

  const save = (verdict: 'right' | 'wrong') => {
    setAll(addFeedback({ at: new Date().toISOString(), h3, ward, layer, time, verdict, ...(verdict === 'wrong' ? { topic, note: note.trim() } : {}) }))
    setMode('thanks')
  }
  const here = all.filter((e) => e.h3 === h3)

  return (
    <section className="border-b border-line-soft px-4 py-3.5">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="eyebrow">Is this right?</h3>
        {here.length > 0 && <span className="text-[10px] text-ink-3">{here.length} note{here.length > 1 ? 's' : ''} for this area</span>}
      </div>
      {mode === 'ask' && (
        <div className="flex gap-2">
          <button onClick={() => save('right')} className="flex flex-1 items-center justify-center gap-1.5 rounded-[3px] border border-line py-1.5 text-[11px] text-ink-2 hover:border-good hover:text-good transition-colors">
            <Check size={12} /> Looks right
          </button>
          <button onClick={() => setMode('wrong')} className="flex flex-1 items-center justify-center gap-1.5 rounded-[3px] border border-line py-1.5 text-[11px] text-ink-2 hover:border-transit hover:text-transit transition-colors">
            <MessageSquareWarning size={12} /> Something's wrong
          </button>
        </div>
      )}
      {mode === 'wrong' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1">
            {TOPICS.map(([k, l]) => (
              <button key={k} onClick={() => setTopic(k)} className={`rounded-[2px] border px-2 py-0.5 text-[10.5px] ${topic === k ? 'border-accent/60 bg-accent/10 text-ink' : 'border-line text-ink-3'}`}>{l}</button>
            ))}
          </div>
          <textarea
            id={`fb-${h3}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="e.g. Bus 302 runs here until 01:30, or this road was dug up three times this year"
            className="w-full resize-none rounded-[3px] border border-line bg-bg px-2 py-1.5 text-[11.5px] text-ink outline-none focus:border-accent"
          />
          <div className="flex gap-2">
            <button onClick={() => save('wrong')} disabled={!note.trim()} className="flex-1 rounded-[3px] bg-accent py-1.5 text-[11px] font-semibold text-bg disabled:opacity-40">Save note</button>
            <button onClick={() => setMode('ask')} className="rounded-[3px] border border-line px-3 py-1.5 text-[11px] text-ink-3">Cancel</button>
          </div>
        </div>
      )}
      {mode === 'thanks' && <p className="text-[11.5px] text-good">Thanks. Your note is saved.</p>}
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[9.5px] leading-snug text-ink-3">Saved on this device only; the team downloads and reviews the notes.</p>
        {all.length > 0 && (
          <button onClick={() => downloadFeedback(all)} className="flex shrink-0 items-center gap-1 text-[10px] text-ink-3 hover:text-ink">
            <Download size={10} /> All notes ({all.length})
          </button>
        )}
      </div>
    </section>
  )
}
