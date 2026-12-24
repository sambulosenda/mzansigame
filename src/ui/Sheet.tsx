import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useGame } from '../store'

/** A sheet along the bottom on phones and down the right on wide screens, so the 3D scene stays in view. */
export function Sheet({ title, close, closeLabel, low, children }: { title: string; close?: () => void; closeLabel?: string; /** Leaves more of the scene in view on a phone. */ low?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null), leave = useRef(close)
  leave.current = close
  useEffect(() => {
    ref.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape' && leave.current && !useGame.getState().menu) { e.preventDefault(); leave.current() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  return (
    <section
      ref={ref} role="dialog" aria-label={title} tabIndex={-1}
      className={`absolute inset-x-0 bottom-0 z-20 mx-auto ${low ? 'max-h-[52%]' : 'max-h-[62%]'} w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl outline-none sm:right-6 sm:bottom-6 sm:left-auto sm:max-h-[80%] sm:max-w-md sm:rounded-2xl`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">{title}</h2>
        {close && <button className="h-11 shrink-0 rounded-full bg-slate-200 px-5 font-bold" onClick={close}>{closeLabel ?? 'Close'}</button>}
      </div>
      {children}
    </section>
  )
}
