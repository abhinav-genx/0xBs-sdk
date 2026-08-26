import { useEffect, useRef } from 'react'

const WATCH = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyB',
  'KeyQ',
  'KeyE',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
])

export function useKeys() {
  const keys = useRef(Object.create(null))

  useEffect(() => {
    const down = (e) => {
      if (WATCH.has(e.code)) {
        keys.current[e.code] = true
        if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      }
    }
    const up = (e) => {
      if (WATCH.has(e.code)) keys.current[e.code] = false
    }
    const blur = () => {
      keys.current = Object.create(null)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  return keys
}
