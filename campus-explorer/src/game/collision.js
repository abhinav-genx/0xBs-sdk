/** Point-in-polygon (xz), ray-cast. Boundary is a closed loop of [x, z]. */
export function pointInPolygon(x, z, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0]
    const zi = poly[i][1]
    const xj = poly[j][0]
    const zj = poly[j][1]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside
    }
  }
  return inside
}

export function resolveCircleAabb(x, z, radius, box) {
  const nx = Math.max(box.minX, Math.min(x, box.maxX))
  const nz = Math.max(box.minZ, Math.min(z, box.maxZ))
  const dx = x - nx
  const dz = z - nz
  const d2 = dx * dx + dz * dz
  if (d2 >= radius * radius) return null
  if (d2 < 1e-8) {
    const left = x - box.minX
    const right = box.maxX - x
    const up = z - box.minZ
    const down = box.maxZ - z
    const m = Math.min(left, right, up, down)
    if (m === left) return { x: box.minX - radius, z }
    if (m === right) return { x: box.maxX + radius, z }
    if (m === up) return { x, z: box.minZ - radius }
    return { x, z: box.maxZ + radius }
  }
  const d = Math.sqrt(d2)
  const push = (radius - d) / d
  return { x: x + dx * push, z: z + dz * push }
}

export function collidePlayer(x, z, radius, colliders, boundary) {
  let px = x
  let pz = z
  for (let i = 0; i < colliders.length; i++) {
    const hit = resolveCircleAabb(px, pz, radius, colliders[i])
    if (hit) {
      px = hit.x
      pz = hit.z
    }
  }
  if (boundary && !pointInPolygon(px, pz, boundary)) {
    return { x, z, blocked: true }
  }
  return { x: px, z: pz, blocked: false }
}

export function distToBuilding(x, z, b) {
  const dx = Math.max(Math.abs(x - b.x) - b.w / 2, 0)
  const dz = Math.max(Math.abs(z - b.z) - b.d / 2, 0)
  return Math.hypot(dx, dz)
}

export function nearestBuilding(x, z, buildings, maxDist = 40) {
  let best = null
  let bestD = maxDist
  let landmark = null
  let landmarkD = 32
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]
    if (!b.landmark && b.category === 'kiosk') continue
    const d = distToBuilding(x, z, b)
    if (b.landmark && d < landmarkD) {
      landmarkD = d
      landmark = b
    }
    if (d < bestD) {
      bestD = d
      best = b
    }
  }
  if (landmark) return { building: landmark, dist: landmarkD }
  return best ? { building: best, dist: bestD } : null
}
