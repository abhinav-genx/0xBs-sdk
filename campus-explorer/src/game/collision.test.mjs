import { collidePlayer, distToBuilding, pointInPolygon, resolveCircleAabb } from './collision.js'
import { campus } from '../data/campus.js'

const box = { minX: -5, maxX: 5, minZ: -5, maxZ: 5, h: 10 }

const center = resolveCircleAabb(0, 0, 0.5, box)
if (!center || Math.abs(center.x) < 5.4) {
  console.error('expected push out of overlapping box', center)
  process.exit(1)
}

const miss = resolveCircleAabb(20, 20, 0.5, box)
if (miss !== null) {
  console.error('expected miss', miss)
  process.exit(1)
}

const originInside = pointInPolygon(0, 0, campus.boundary)
if (!originInside) {
  console.error('campus origin should be inside OSM polygon')
  process.exit(1)
}

const mall = campus.buildings.find((b) => b.id === 'uni-mall')
if (!mall || mall.w < 100) {
  console.error('Uni-Mall footprint missing or too small', mall)
  process.exit(1)
}

const library = campus.buildings.find((b) => b.id === 'library')
const doorDist = distToBuilding(4, 250, library)
if (doorDist > 25) {
  console.error('library south door should be near spawn', doorDist)
  process.exit(1)
}

const gate = campus.spawns['main-gate']
const blocked = collidePlayer(gate.x, gate.z, 0.55, campus.colliders, campus.boundary)
if (blocked.blocked) {
  console.error('main-gate spawn outside campus')
  process.exit(1)
}

console.log('campus checks ok', {
  buildings: campus.buildings.length,
  quests: campus.questIds.length,
  mall: [mall.x, mall.z, mall.w],
})
