import { useLayoutEffect, useMemo, useRef } from 'react'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { campus } from '../data/campus'
import { facadeTexture, repeatForBuilding } from './facades'

function hash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

function Building({ b, highlight }) {
  const repeat = useMemo(() => repeatForBuilding(b.w, b.h), [b.w, b.h])
  const tex = useMemo(() => {
    const t = facadeTexture(b.color, b.category).clone()
    t.repeat.set(repeat[0], repeat[1])
    t.needsUpdate = true
    return t
  }, [b.color, b.category, repeat])
  const mesh = b.mesh || 'building'
  const h = b.category === 'gate' && !b.id.startsWith('main-gate') ? Math.min(b.h, 10) : b.h

  if (mesh === 'sculpture') {
    return (
      <group position={[b.x, 0, b.z]}>
        <mesh position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[2.2, 2.6, 0.8, 12]} />
          <meshStandardMaterial color="#5c4a32" roughness={0.8} />
        </mesh>
        <mesh position={[0, 3.2, 0]}>
          <coneGeometry args={[1.6, 5.4, 7]} />
          <meshStandardMaterial color="#f37021" emissive="#f37021" emissiveIntensity={0.35} roughness={0.35} />
        </mesh>
        <mesh position={[0, 5.6, 0]}>
          <coneGeometry args={[0.9, 3.2, 6]} />
          <meshStandardMaterial color="#ffd166" emissive="#ffb703" emissiveIntensity={0.45} />
        </mesh>
        <Text position={[0, 8.4, 0]} fontSize={1.4} color="#fff7e8" anchorX="center" outlineWidth={0.04} outlineColor="#7a2e00">
          Gyan Jyoti
        </Text>
      </group>
    )
  }

  if (mesh === 'theatre') {
    return (
      <group position={[b.x, 0, b.z]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[0, 0.25 + i * 0.45, 4 - i * 1.5]} rotation={[-0.08, 0, 0]}>
            <boxGeometry args={[b.w - i * 4, 0.45, 3.2]} />
            <meshStandardMaterial color="#8d6b7d" roughness={0.85} />
          </mesh>
        ))}
        <mesh position={[0, 0.08, -8]}>
          <boxGeometry args={[18, 0.16, 10]} />
          <meshStandardMaterial color="#5c4033" />
        </mesh>
      </group>
    )
  }

  if (mesh === 'kiosk') {
    return (
      <group position={[b.x, 0, b.z]}>
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[b.w, 2.2, b.d]} />
          <meshStandardMaterial color={b.color} roughness={0.6} />
        </mesh>
        <mesh position={[0, 2.35, 0]} rotation={[0, 0, 0.08]}>
          <boxGeometry args={[b.w + 0.8, 0.18, b.d + 0.8]} />
          <meshStandardMaterial color="#c1121f" />
        </mesh>
      </group>
    )
  }

  const roofColor =
    b.category === 'mall'
      ? '#9a3412'
      : b.category === 'hospital'
        ? '#ffffff'
        : b.category === 'library'
          ? '#1b4d56'
          : '#6b5344'

  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, h, b.d]} />
        <meshStandardMaterial
          map={tex}
          color={highlight ? '#ffe1c4' : '#ffffff'}
          roughness={0.62}
          metalness={b.category === 'mall' ? 0.18 : 0.04}
          emissive={highlight ? '#f37021' : '#000000'}
          emissiveIntensity={highlight ? 0.12 : 0}
        />
      </mesh>
      <mesh position={[0, h + 0.35, 0]}>
        <boxGeometry args={[b.w + 0.8, 0.7, b.d + 0.8]} />
        <meshStandardMaterial color={roofColor} roughness={0.8} />
      </mesh>
      {b.category === 'hospital' && (
        <mesh position={[0, h + 1.3, 0]}>
          <boxGeometry args={[6, 1.4, 1.4]} />
          <meshStandardMaterial color="#e11d48" />
        </mesh>
      )}
      {b.category === 'hospital' && (
        <mesh position={[0, h + 1.3, 0]}>
          <boxGeometry args={[1.4, 1.4, 6]} />
          <meshStandardMaterial color="#e11d48" />
        </mesh>
      )}
      {b.category === 'mall' && (
        <mesh position={[0, h + 2.2, 0]}>
          <boxGeometry args={[Math.min(b.w * 0.6, 48), 2.4, 2.2]} />
          <meshStandardMaterial color="#f37021" emissive="#f37021" emissiveIntensity={0.4} />
        </mesh>
      )}
      {(highlight || b.id === 'uni-mall' || b.id === 'library' || b.id === 'main-gate-1a') && h > 6 && (
        <Text
          position={[0, h + (b.category === 'mall' ? 4.2 : 2.2), b.d / 2 + 0.2]}
          fontSize={Math.min(4.2, Math.max(1.6, b.w / 18))}
          color="#fff7e8"
          anchorX="center"
          outlineWidth={0.08}
          outlineColor="#2b1408"
          maxWidth={Math.max(12, b.w * 0.9)}
        >
          {b.name}
        </Text>
      )}
    </group>
  )
}

function RoadSegment({ a, b, width }) {
  const geom = useMemo(() => {
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const len = Math.hypot(dx, dz)
    return { len, midX: (a[0] + b[0]) / 2, midZ: (a[1] + b[1]) / 2, rot: Math.atan2(dx, dz) }
  }, [a, b])
  if (geom.len < 1) return null
  return (
    <mesh position={[geom.midX, 0.04, geom.midZ]} rotation={[0, geom.rot, 0]} receiveShadow>
      <boxGeometry args={[width, 0.08, geom.len + 0.4]} />
      <meshStandardMaterial color="#4a4a4c" roughness={0.95} />
    </mesh>
  )
}

function Trees() {
  const trunkRef = useRef()
  const crownRef = useRef()
  const spots = useMemo(() => {
    const list = []
    campus.buildings.forEach((b, i) => {
      if (b.category === 'kiosk' || b.w * b.d < 80) return
      const n = b.landmark ? 3 : 1
      for (let k = 0; k < n; k++) {
        const ang = hash(i * 9 + k) * Math.PI * 2
        const rad = Math.max(b.w, b.d) * 0.55 + 6 + hash(i + k * 3) * 8
        list.push([b.x + Math.cos(ang) * rad, b.z + Math.sin(ang) * rad, 0.8 + hash(i * k + 2) * 0.7])
      }
    })
    campus.boundary.forEach((p, i) => {
      if (i % 3 !== 0) return
      const n = campus.boundary[(i + 1) % campus.boundary.length]
      list.push([(p[0] + n[0]) / 2 + 4, (p[1] + n[1]) / 2 + 4, 1])
    })
    return list
  }, [])

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    spots.forEach((s, i) => {
      dummy.position.set(s[0], 1.1, s[1])
      dummy.rotation.set(0, hash(i) * 6, 0)
      dummy.scale.set(1, s[2], 1)
      dummy.updateMatrix()
      trunkRef.current.setMatrixAt(i, dummy.matrix)
      dummy.position.set(s[0], 3.6 * s[2], s[1])
      dummy.scale.set(0.9 + hash(i + 4) * 0.5, s[2], 0.9 + hash(i + 7) * 0.4)
      dummy.updateMatrix()
      crownRef.current.setMatrixAt(i, dummy.matrix)
    })
    trunkRef.current.instanceMatrix.needsUpdate = true
    crownRef.current.instanceMatrix.needsUpdate = true
  }, [spots])

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[null, null, spots.length]}>
        <cylinderGeometry args={[0.28, 0.38, 2.2, 6]} />
        <meshStandardMaterial color="#5c4033" />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[null, null, spots.length]}>
        <coneGeometry args={[2.1, 4.4, 7]} />
        <meshStandardMaterial color="#2f6a38" roughness={0.9} />
      </instancedMesh>
    </group>
  )
}

function Fence() {
  const posts = useMemo(() => {
    const pts = []
    for (let i = 0; i < campus.boundary.length - 1; i++) {
      const a = campus.boundary[i]
      const b = campus.boundary[i + 1]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const steps = Math.max(1, Math.floor(len / 14))
      for (let s = 0; s < steps; s++) {
        const t = s / steps
        const x = a[0] + (b[0] - a[0]) * t
        const z = a[1] + (b[1] - a[1]) * t
        if (z < -760 && x > 270 && x < 360) continue
        pts.push([x, z])
      }
    }
    return pts
  }, [])
  return (
    <group>
      {posts.map((p, i) => (
        <mesh key={i} position={[p[0], 1.2, p[1]]}>
          <boxGeometry args={[0.18, 2.4, 0.18]} />
          <meshStandardMaterial color="#8d99ae" metalness={0.4} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

function Fountain() {
  return (
    <group position={[100, 0, -248]}>
      <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[18, 24]} />
        <meshStandardMaterial color="#b8c4c2" />
      </mesh>
      <mesh position={[0, 0.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[9, 20]} />
        <meshStandardMaterial color="#4ea0c8" transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[1.1, 1.4, 1.8, 10]} />
        <meshStandardMaterial color="#d9c4a3" />
      </mesh>
    </group>
  )
}

function GateArch() {
  return (
    <group position={[308, 0, -820]}>
      <mesh position={[-9, 4, 0]}>
        <boxGeometry args={[1.6, 8, 1.6]} />
        <meshStandardMaterial color="#e8d5b7" />
      </mesh>
      <mesh position={[9, 4, 0]}>
        <boxGeometry args={[1.6, 8, 1.6]} />
        <meshStandardMaterial color="#e8d5b7" />
      </mesh>
      <mesh position={[0, 8.3, 0]}>
        <boxGeometry args={[20, 2.2, 2]} />
        <meshStandardMaterial color="#f37021" emissive="#f37021" emissiveIntensity={0.25} />
      </mesh>
      <Text position={[0, 8.35, 1.2]} fontSize={1.5} color="#fff7e8" anchorX="center">
        LOVELY PROFESSIONAL UNIVERSITY
      </Text>
    </group>
  )
}

export function World({ nearbyId }) {
  const roads = campus.roads

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[2400, 2400]} />
        <meshStandardMaterial color="#7aa35a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[40, 0, -40]} receiveShadow>
        <planeGeometry args={[1100, 1700]} />
        <meshStandardMaterial color="#6f9b55" />
      </mesh>
      <mesh position={[320, 0.02, -890]} receiveShadow>
        <boxGeometry args={[900, 0.08, 36]} />
        <meshStandardMaterial color="#3f3f42" />
      </mesh>
      <Text position={[320, 0.4, -890]} rotation={[-Math.PI / 2, 0, 0]} fontSize={4} color="#f4d35e" anchorX="center">
        NH-1  ·  G.T. ROAD
      </Text>

      {roads.map((r, ri) =>
        r.pts.slice(0, -1).map((p, i) => (
          <RoadSegment key={`${ri}-${i}`} a={p} b={r.pts[i + 1]} width={r.width} />
        )),
      )}

      {campus.grounds.map((g) => (
        <mesh key={g.id} position={[g.x, 0.03, g.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[g.w, g.d]} />
          <meshStandardMaterial color={g.color} roughness={0.95} />
        </mesh>
      ))}

      {campus.buildings.map((b) => (
        <Building key={b.id} b={b} highlight={nearbyId === b.id} />
      ))}

      <Fountain />
      <GateArch />
      <Trees />
      <Fence />

      <hemisphereLight args={['#c8e4ff', '#5c7a3a', 0.72]} />
      <directionalLight
        position={[180, 260, -120]}
        intensity={1.35}
        color="#fff4d6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-far={900}
        shadow-camera-left={-400}
        shadow-camera-right={400}
        shadow-camera-top={400}
        shadow-camera-bottom={-400}
      />
      <ambientLight intensity={0.28} />
    </group>
  )
}
