import { RotateCcw, Scissors } from 'lucide-react'
import type { CSSProperties } from 'react'
import { videoTime } from './videoWorkflow'

const minSpan = 0.1
const arrowSteps: Record<string, number> = { ArrowLeft: -.1, ArrowDown: -.1, ArrowRight: .1, ArrowUp: .1 }
export default function VideoTrimTimeline({ duration, start, end, time, onSeek, onChange }: {
  duration: number
  start: number
  end: number
  time: number
  onSeek: (time: number) => void
  onChange: (field: 'trimStart' | 'trimEnd', value: number) => void
}) {
  const percent = (seconds: number) => `${Math.min(100, Math.max(0, seconds / duration * 100))}%`
  const setStart = (value: number) => onChange('trimStart', Math.max(0, Math.min(value, end - minSpan)))
  const setEnd = (value: number) => onChange('trimEnd', Math.min(duration, Math.max(value, start + minSpan)))
  return <div className="vw-trim">
    <div className="vw-range-summary">
      <span><strong>使用する範囲</strong> {videoTime(start)} 〜 {videoTime(end)}</span>
      <output>{videoTime(end - start)}</output>
      <button type="button" onClick={() => { onChange('trimStart', 0); onChange('trimEnd', duration) }}><RotateCcw size={15} />全範囲に戻す</button>
    </div>
    <div className="vw-timeline" style={{ '--trim-start': percent(start), '--trim-end': percent(end), '--playhead': percent(time) } as CSSProperties}>
      <span className="vw-timeline-track" aria-hidden="true" onPointerDown={event => {
        const { left, width } = event.currentTarget.getBoundingClientRect()
        if (width > 0) onSeek(Math.min(duration, Math.max(0, (event.clientX - left) / width * duration)))
      }} />
      <span className="vw-timeline-playhead" aria-hidden="true" />
      <input type="range" className="vw-trim-start" aria-label="開始位置" aria-valuetext={videoTime(start)} min={0} max={duration} step="any" value={start}
        onKeyDown={event => { if (!Object.hasOwn(arrowSteps, event.key)) return; event.preventDefault(); setStart(start + arrowSteps[event.key]) }}
        onChange={event => { const value = Math.min(Number(event.target.value), end - minSpan); setStart(value); onSeek(Math.max(0, value)) }} />
      <input type="range" className="vw-trim-end" aria-label="終了位置" aria-valuetext={videoTime(end)} min={0} max={duration} step="any" value={end}
        onKeyDown={event => { if (!Object.hasOwn(arrowSteps, event.key)) return; event.preventDefault(); setEnd(end + arrowSteps[event.key]) }}
        onChange={event => { const value = Math.max(Number(event.target.value), start + minSpan); setEnd(value); onSeek(Math.min(duration, value)) }} />
    </div>
    <div className="vw-playhead-row"><output>{videoTime(time)}</output><input type="range" aria-label="切り取り元の再生位置" aria-valuetext={videoTime(time)} min={0} max={duration} step="any" value={time} onChange={event => onSeek(Number(event.target.value))} /><span>{videoTime(duration)}</span></div>
    <div className="vw-trim-markers">
      <button type="button" onClick={() => setStart(time)}><Scissors size={16} />ここを開始</button>
      <button type="button" onClick={() => setEnd(time)}><Scissors size={16} />ここを終了</button>
    </div>
    <details className="vw-trim-exact">
      <summary>秒数で指定</summary>
      <div>
        <label>開始秒<input type="number" min={0} max={duration} step="0.01" value={Number(start.toFixed(2))} onChange={event => onChange('trimStart', Number(event.target.value))} /></label>
        <label>終了秒<input type="number" min={0} max={duration} step="0.01" value={Number(end.toFixed(2))} onChange={event => onChange('trimEnd', Number(event.target.value))} /></label>
      </div>
    </details>
  </div>
}
