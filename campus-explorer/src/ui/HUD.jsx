import { useEffect, useMemo, useRef } from 'react'
import { campus, QUEST_IDS } from '../data/campus'

function headingDeg(yaw) {
  let d = (-yaw * 180) / Math.PI
  d = ((d % 360) + 360) % 360
  return d
}

function compassLabel(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  return dirs[Math.round(deg / 45) % 8]
}

export function HUD({
  player,
  visited,
  mapOpen,
  onToggleMap,
  onTeleport,
  paused,
}) {
  const canvasRef = useRef(null)
  const nearby = player?.nearby?.building
  const dist = player?.nearby?.dist
  const questTotal = QUEST_IDS.length
  const questDone = QUEST_IDS.filter((id) => visited.has(id)).length
  const heading = headingDeg(player?.yaw ?? 0)

  const landmarks = useMemo(
    () => campus.buildings.filter((b) => b.landmark),
    [],
  )

  useEffect(() => {
    const c = canvasRef.current
    if (!c || !player) return
    const ctx = c.getContext('2d')
    const w = c.width
    const h = c.height
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(18, 22, 20, 0.82)'
    ctx.fillRect(0, 0, w, h)

    const xs = campus.boundary.map((p) => p[0])
    const zs = campus.boundary.map((p) => p[1])
    const minX = Math.min(...xs) - 40
    const maxX = Math.max(...xs) + 40
    const minZ = Math.min(...zs) - 40
    const maxZ = Math.max(...zs) + 40
    const sx = w / (maxX - minX)
    const sz = h / (maxZ - minZ)
    const s = Math.min(sx, sz)
    const ox = (w - (maxX - minX) * s) / 2
    const oz = (h - (maxZ - minZ) * s) / 2
    const tx = (x) => ox + (x - minX) * s
    const tz = (z) => oz + (z - minZ) * s

    ctx.beginPath()
    campus.boundary.forEach((p, i) => {
      if (i === 0) ctx.moveTo(tx(p[0]), tz(p[1]))
      else ctx.lineTo(tx(p[0]), tz(p[1]))
    })
    ctx.closePath()
    ctx.fillStyle = '#2d5a34'
    ctx.fill()
    ctx.strokeStyle = '#f37021'
    ctx.lineWidth = 1.5
    ctx.stroke()

    campus.buildings.forEach((b) => {
      ctx.fillStyle = visited.has(b.id) ? '#ffe08a' : b.color
      ctx.globalAlpha = b.landmark ? 1 : 0.7
      ctx.fillRect(tx(b.x - b.w / 2), tz(b.z - b.d / 2), Math.max(1.5, b.w * s), Math.max(1.5, b.d * s))
    })
    ctx.globalAlpha = 1

    const px = tx(player.x)
    const pz = tz(player.z)
    ctx.save()
    ctx.translate(px, pz)
    ctx.rotate(-player.yaw)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(5, 6)
    ctx.lineTo(0, 3)
    ctx.lineTo(-5, 6)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }, [player, visited, mapOpen])

  return (
    <div className={`hud ${paused ? 'paused' : ''}`}>
      <div className="top-left">
        <div className="brand">
          <span>LPU Campus Explorer</span>
          <small>Phagwara · 1:1 walk</small>
        </div>
        <div className="quest">
          Orientation {questDone}/{questTotal}
          <div className="bar">
            <i style={{ width: `${(questDone / questTotal) * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="compass">
        <b>{compassLabel(heading)}</b>
        <span>{Math.round(heading)}°</span>
      </div>

      <div className="top-right">
        <button type="button" onClick={onToggleMap}>
          {mapOpen ? 'Close map' : 'Map · M'}
        </button>
        <div className="mode">
          {player?.mode === 'cycle' ? 'Cycle' : player?.mode === 'sprint' ? 'Sprint' : 'Walk'}
          {player?.speed ? ` · ${player.speed.toFixed(0)} m/s` : ''}
        </div>
      </div>

      {nearby && (
        <article className="near-card">
          <p className="cat">{nearby.category.replace('-', ' ')}</p>
          <h2>{nearby.name}</h2>
          <p className="short">{nearby.short}</p>
          <p>{nearby.blurb}</p>
          <p className="tips">{nearby.tips}</p>
          <p className="dist">{Math.round(dist)} m away · ~{Math.max(1, Math.round(dist / 1.25 / 60))} min real walk</p>
          {nearby.quest && (
            <p className={`stamp ${visited.has(nearby.id) ? 'done' : ''}`}>
              {visited.has(nearby.id) ? 'Orientation stamp collected' : 'Walk closer to stamp this landmark'}
            </p>
          )}
        </article>
      )}

      <div className={`minimap wrap ${mapOpen ? 'open' : ''}`}>
        <canvas ref={canvasRef} width={mapOpen ? 520 : 220} height={mapOpen ? 720 : 280} />
        {mapOpen && (
          <div className="legend">
            <p>Click a landmark to teleport. North is up.</p>
            <ul>
              {landmarks.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => onTeleport(b)}>
                    {visited.has(b.id) ? '●' : '○'} {b.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <footer className="help">
        WASD move · Shift sprint · B cycle · Space jump · Q/E or arrows turn · click to look · M map · Esc pause
      </footer>
    </div>
  )
}
