import { useGame } from '../store'

export function Intro({ ready, progress, error, retry }: { ready: boolean; progress: number; error: string; retry: () => void }) {
  const touch = matchMedia('(pointer: coarse)').matches
  return (
    <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-ink/85 via-ink/25 to-transparent p-6 pb-10 text-white sm:p-12">
      <h1 className="text-5xl leading-none font-extrabold tracking-tight sm:text-7xl">Long Street</h1>
      <p className="mt-3 max-w-md text-lg leading-snug">Walk a real Cape Town street, built from map data at true scale.</p>
      {error ? (
        <div className="mt-6 flex items-center gap-4">
          <button className="h-14 rounded-full bg-sun px-8 text-lg font-bold text-ink" onClick={retry}>Try again</button>
          <p>The street didn’t load. Check your connection.</p>
        </div>
      ) : (
        <button
          className="mt-6 h-14 w-fit rounded-full bg-sun px-10 text-lg font-bold text-ink disabled:opacity-60" disabled={!ready}
          onClick={() => useGame.getState().set({ started: true })}
        >
          {ready ? 'Start walking' : progress < 1 ? `Loading ${Math.round(progress * 100)}%` : 'Building the street…'}
        </button>
      )}
      <p className="mt-5 text-sm text-white/85">
        {touch ? 'Left thumb walks. Drag anywhere else to look around.' : 'WASD to walk, Shift to run, drag to look around.'}
      </p>
      <p className="mt-1 text-sm text-white/70">Map data © OpenStreetMap contributors</p>
    </div>
  )
}
