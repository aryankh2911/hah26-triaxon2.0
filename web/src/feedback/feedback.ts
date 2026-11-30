// "Is this right?" ground-truth feedback. There is no server: entries are kept in this browser's localStorage
// and exported as a JSON file the team reviews. The UI says so plainly.
export type FeedbackTopic = 'transit' | 'roads' | 'money' | 'other'

export interface FeedbackEntry {
  at: string
  h3: string
  ward: string
  layer: string
  time: string
  verdict: 'right' | 'wrong'
  topic?: FeedbackTopic
  note?: string
}

const KEY = 'ib-feedback-v1'

export function loadFeedback(): FeedbackEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as FeedbackEntry[]) : []
  } catch {
    return []
  }
}

export function addFeedback(e: FeedbackEntry): FeedbackEntry[] {
  const all = [...loadFeedback(), e]
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    /* storage blocked (private mode): the entry still counts for this session */
  }
  return all
}

export function downloadFeedback(entries: FeedbackEntry[]) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 1)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `invisible-bill-feedback-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
