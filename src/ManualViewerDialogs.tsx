import { Copy, Printer, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import StepVideoPlayer from './StepVideoPlayer'
import type { DecisionNodeMedia, Manual, VideoClip } from './types'
import { manualName } from './manualIndex'
import './ManualViewerDialogs.css'

function ViewerDialog({ title, onClose, children, kind }: { title: string; onClose: () => void; children: ReactNode; kind: 'video' | 'qr' }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={dialog} className={`viewer-dialog viewer-dialog-${kind}`} aria-labelledby="viewer-dialog-title"
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <header><h2 id="viewer-dialog-title">{title}</h2><button type="button" aria-label="閉じる" title="閉じる" onClick={onClose}><X size={21} aria-hidden="true" /></button></header>
    {children}
  </dialog>
}

export type ViewerVideoRequest =
  | { media: DecisionNodeMedia }
  | { title: string; clips: VideoClip[]; index: number; time: number }

export function ManualVideoDialog({ request, onClose }: { request: ViewerVideoRequest; onClose: () => void }) {
  const [index, setIndex] = useState('media' in request ? 0 : request.index)
  const clip = 'media' in request ? undefined : request.clips[index]
  const media = 'media' in request ? request.media : clip && { ...clip, kind: 'video' as const, uploadedAt: '', videoEdit: { ...clip, trimEnd: clip.trimEnd > clip.trimStart ? clip.trimEnd : 0 } }
  if (!media) return null
  return <ViewerDialog title={'media' in request ? media.name : request.title} onClose={onClose} kind="video">
    <StepVideoPlayer key={index} media={media} autoPlay
      initialTime={!('media' in request) && index === request.index ? request.time : undefined}
      onPlaybackEnd={!('media' in request) && index + 1 < request.clips.length ? () => setIndex(index + 1) : undefined} />
    {!('media' in request) && request.clips.length > 1 && <footer className="viewer-dialog-playlist">{index + 1} / {request.clips.length}　{media.name}</footer>}
  </ViewerDialog>
}

export function ManualQrDialog({ manual, url, onClose, onPrint }: { manual: Manual; url: string; onClose: () => void; onPrint: () => void }) {
  const [copyStatus, setCopyStatus] = useState('')
  const title = manualName(manual)
  return <ViewerDialog title="QR発行" onClose={onClose} kind="qr">
    <section className="manual-qr-panel" id="manual-qr-panel">
      <h3>{title}</h3>
      <QRCodeSVG aria-label={`${title}を開くQRコード`} className="manual-qr-code" level="M" marginSize={2} size={164} value={url} />
      <small>整理No: {manual.controlNo || '未設定'}</small>
      <div className="manual-qr-actions">
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(url); setCopyStatus('リンクをコピーしました') }
          catch { setCopyStatus('コピーできませんでした。下のリンクを選択してください。') }
        }}><Copy size={16} aria-hidden="true" />リンクをコピー</button>
        <button type="button" onClick={onPrint}><Printer size={16} aria-hidden="true" />QRコードを印刷</button>
      </div>
      <output role="status">{copyStatus}</output>
      {copyStatus.startsWith('コピーできません') && <input aria-label="閲覧リンク" value={url} readOnly onFocus={event => event.currentTarget.select()} />}
    </section>
  </ViewerDialog>
}
