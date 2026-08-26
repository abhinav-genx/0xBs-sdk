import { Canvas } from '@react-three/fiber'
import { Sky } from '@react-three/drei'
import { Player } from './Player'
import { World } from './World'

export function Scene({ spawn, paused, nearbyId, onState }) {
  return (
    <Canvas
      shadows
      camera={{ fov: 65, near: 0.12, far: 1800, position: [spawn.x, 3, spawn.z] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <color attach="background" args={['#9ec9e6']} />
      <fog attach="fog" args={['#b9d6ea', 80, 560]} />
      <Sky sunPosition={[80, 40, -20]} turbidity={6} rayleigh={1.4} mieCoefficient={0.01} />
      <World nearbyId={nearbyId} />
      <Player key={`${spawn.x.toFixed(1)}-${spawn.z.toFixed(1)}`} spawn={spawn} paused={paused} locked={!paused} onState={onState} />
    </Canvas>
  )
}
