import { useCallback, useEffect, useState } from 'react'
import { Scene } from './game/Scene'
import { StartScreen } from './ui/StartScreen'
import { HUD } from './ui/HUD'
import { campus, QUEST_IDS } from './data/campus'
import { collidePlayer } from './game/collision'

function spawnBeside(b) {
  const tries = [
    { x: b.x, z: b.z + b.d / 2 + 14, yaw: 0 },
    { x: b.x, z: b.z - b.d / 2 - 14, yaw: Math.PI },
    { x: b.x + b.w / 2 + 14, z: b.z, yaw: Math.PI / 2 },
    { x: b.x - b.w / 2 - 14, z: b.z, yaw: -Math.PI / 2 },
  ]
  for (const t of tries) {
    const resolved = collidePlayer(t.x, t.z, 0.7, campus.colliders, campus.boundary)
    if (!resolved.blocked) {
      return { label: b.name, x: resolved.x, y: 1.7, z: resolved.z, yaw: t.yaw }
    }
  }
  return { label: b.name, ...tries[0], y: 1.7 }
}

export default function App() {
  const [spawn, setSpawn] = useState(null)
  const [player, setPlayer] = useState(null)
  const [visited, setVisited] = useState(() => new Set())
  const [mapOpen, setMapOpen] = useState(false)
  const [paused, setPaused] = useState(false)

  const onState = useCallback((s) => {
    setPlayer(s)
    const id = s.nearby?.building?.id
    if (id && QUEST_IDS.includes(id) && s.nearby.dist < 24) {
      setVisited((prev) => {
        if (prev.has(id)) return prev
        const next = new Set(prev)
        next.add(id)
        return next
      })
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (!spawn) return
      if (e.code === 'KeyM') {
        setMapOpen((open) => !open)
        document.exitPointerLock?.()
      }
      if (e.code === 'Escape') {
        setMapOpen(false)
        setPaused((p) => (mapOpen ? false : !p))
        document.exitPointerLock?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [spawn, mapOpen])

  const teleport = (b) => {
    setSpawn(spawnBeside(b))
    setMapOpen(false)
    setPaused(false)
  }

  if (!spawn) {
    return <StartScreen onStart={(s) => setSpawn({ ...s })} />
  }

  return (
    <div className="app">
      <Scene
        spawn={spawn}
        paused={paused || mapOpen}
        nearbyId={player?.nearby?.building?.id}
        onState={onState}
      />
      <HUD
        player={player}
        visited={visited}
        mapOpen={mapOpen}
        paused={paused || mapOpen}
        onToggleMap={() => setMapOpen((v) => !v)}
        onTeleport={teleport}
      />
      {paused && !mapOpen && (
        <div className="pause">
          <div>
            <h2>Paused</h2>
            <p>Click the campus to look around again. Esc resumes.</p>
            <button type="button" onClick={() => setPaused(false)}>
              Resume walk
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
