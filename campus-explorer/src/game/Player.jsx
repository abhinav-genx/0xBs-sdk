import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { campus } from '../data/campus'
import { collidePlayer, nearestBuilding } from './collision'
import { useKeys } from './useKeys'

const WALK = 6.2
const SPRINT = 11.5
const CYCLE = 16.5
const RADIUS = 0.55
const EYE = 1.62
const GRAVITY = 24
const JUMP = 7.2

export function Player({ spawn, locked, paused, onState }) {
  const { camera, gl } = useThree()
  const keys = useKeys()
  const pos = useRef({ x: spawn.x, y: spawn.y, z: spawn.z })
  const yaw = useRef(spawn.yaw ?? 0)
  const pitch = useRef(-0.12)
  const vy = useRef(0)
  const grounded = useRef(true)
  const bob = useRef(0)
  const report = useRef(0)
  const cycling = useRef(false)

  useEffect(() => {
    pos.current = { x: spawn.x, y: spawn.y, z: spawn.z }
    yaw.current = spawn.yaw ?? 0
    pitch.current = -0.12
    vy.current = 0
  }, [spawn])

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'KeyB' && !e.repeat) cycling.current = !cycling.current
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const el = gl.domElement
    const onClick = () => {
      if (!paused) el.requestPointerLock()
    }
    const onMove = (e) => {
      if (document.pointerLockElement !== el || paused) return
      yaw.current -= e.movementX * 0.0022
      pitch.current -= e.movementY * 0.0018
      pitch.current = Math.max(-1.2, Math.min(1.15, pitch.current))
    }
    el.addEventListener('click', onClick)
    window.addEventListener('mousemove', onMove)
    return () => {
      el.removeEventListener('click', onClick)
      window.removeEventListener('mousemove', onMove)
    }
  }, [gl, paused])

  useFrame((_, dt) => {
    const t = Math.min(dt, 0.05)
    const k = keys.current
    if (!paused) {
      if (k.KeyQ || k.ArrowLeft) yaw.current += 1.6 * t
      if (k.KeyE || k.ArrowRight) yaw.current -= 1.6 * t
    }

    const forward = (k.KeyW || k.ArrowUp ? 1 : 0) + (k.KeyS || k.ArrowDown ? -1 : 0)
    const strafe = (k.KeyD ? 1 : 0) + (k.KeyA ? -1 : 0)
    const moving = forward !== 0 || strafe !== 0
    const sprinting = k.ShiftLeft || k.ShiftRight
    const speed = paused ? 0 : cycling.current && moving ? CYCLE : sprinting ? SPRINT : WALK

    if (!paused && k.Space && grounded.current) {
      vy.current = JUMP
      grounded.current = false
      cycling.current = false
    }

    const sin = Math.sin(yaw.current)
    const cos = Math.cos(yaw.current)
    // yaw 0 looks -Z (north). strafe along +X when yaw 0.
    let dx = 0
    let dz = 0
    if (moving && !paused) {
      const len = Math.hypot(forward, strafe) || 1
      const f = forward / len
      const s = strafe / len
      dx = (-sin * f + cos * s) * speed * t
      dz = (-cos * f - sin * s) * speed * t
    }

    const nextX = collidePlayer(
      pos.current.x + dx,
      pos.current.z,
      RADIUS,
      campus.colliders,
      campus.boundary,
    )
    pos.current.x = nextX.x
    const nextZ = collidePlayer(
      pos.current.x,
      pos.current.z + dz,
      RADIUS,
      campus.colliders,
      campus.boundary,
    )
    pos.current.x = nextZ.x
    pos.current.z = nextZ.z

    vy.current -= GRAVITY * t
    pos.current.y += vy.current * t
    if (pos.current.y <= 1.7) {
      pos.current.y = 1.7
      vy.current = 0
      grounded.current = true
    }

    if (moving && grounded.current && !paused) bob.current += t * (sprinting || cycling.current ? 12 : 8)
    else bob.current *= 0.9

    const eyeBob = Math.sin(bob.current) * (moving ? 0.045 : 0)
    camera.position.set(pos.current.x, pos.current.y + EYE - 1.7 + eyeBob, pos.current.z)
    camera.rotation.order = 'YXZ'
    camera.rotation.y = yaw.current
    camera.rotation.x = pitch.current
    camera.rotation.z = 0

    report.current += t
    if (report.current > 0.08) {
      report.current = 0
      const near = nearestBuilding(pos.current.x, pos.current.z, campus.buildings, 36)
      onState({
        x: pos.current.x,
        z: pos.current.z,
        y: pos.current.y,
        yaw: yaw.current,
        speed: moving ? speed : 0,
        mode: cycling.current ? 'cycle' : sprinting ? 'sprint' : 'walk',
        nearby: near,
        locked,
      })
    }
  })

  return null
}
