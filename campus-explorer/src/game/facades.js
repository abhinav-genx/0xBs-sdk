import * as THREE from 'three'

const cache = new Map()

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function facadeTexture(color, category) {
  const key = color + category
  if (cache.has(key)) return cache.get(key)

  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const [r, g, b] = hexToRgb(color)
  ctx.fillStyle = `rgb(${r},${g},${b})`
  ctx.fillRect(0, 0, 256, 256)

  const cols = category === 'kiosk' ? 2 : 5
  const rows = category === 'kiosk' ? 2 : 7
  const marginX = 18
  const marginY = 22
  const gapX = 10
  const gapY = 12
  const winW = (256 - marginX * 2 - gapX * (cols - 1)) / cols
  const winH = (256 - marginY * 2 - gapY * (rows - 1)) / rows

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = marginX + col * (winW + gapX)
      const y = marginY + row * (winH + gapY)
      const lit = (row * 7 + col * 13 + color.length) % 5 !== 0
      if (category === 'mall') {
        ctx.fillStyle = lit ? 'rgba(255, 230, 180, 0.85)' : 'rgba(40, 70, 110, 0.55)'
      } else if (category === 'library') {
        ctx.fillStyle = lit ? 'rgba(180, 230, 230, 0.7)' : 'rgba(20, 40, 50, 0.45)'
      } else if (category === 'hospital') {
        ctx.fillStyle = 'rgba(210, 230, 245, 0.8)'
      } else if (category === 'hostel-g' || category === 'hostel-b') {
        ctx.fillStyle = lit ? 'rgba(255, 244, 220, 0.55)' : 'rgba(30, 30, 40, 0.25)'
      } else {
        ctx.fillStyle = lit ? 'rgba(255, 248, 230, 0.45)' : 'rgba(70, 90, 110, 0.35)'
      }
      ctx.fillRect(x, y, winW, winH)
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(x, y, winW, 3)
    }
  }

  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  ctx.fillRect(0, 0, 256, 10)
  ctx.fillRect(0, 246, 256, 10)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  cache.set(key, tex)
  return tex
}

export function repeatForBuilding(w, h) {
  return [Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 3.4))]
}
