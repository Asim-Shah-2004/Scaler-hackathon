import { Capacitor, registerPlugin } from '@capacitor/core'
import { Canvas, type ThreeEvent, useLoader, useThree } from '@react-three/fiber'
import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import { Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import asset from '../assets/body.glb?url'
import type { BodyPoint, BodyRegion } from '../lib/types'
import type { Strings } from '../lib/i18n'

const bodyMesh = registerPlugin<{ getModel(): Promise<{ data: string }> }>('BodyMesh')
const source = Capacitor.isPluginAvailable('BodyMesh')
  ? bodyMesh.getModel().then(({ data }) => 'data:model/gltf-binary;base64,' + data).catch(() => asset)
  : Promise.resolve(asset)
void source.then((url) => useLoader.preload(GLTFLoader, url))

const anchors = {
  head: [0, 0.89, 0.09],
  neck: [0, 0.72, 0.08],
  chest: [0, 0.53, 0.16],
  upper_abdomen: [0, 0.33, 0.16],
  lower_abdomen: [0, 0.15, 0.15],
  pelvis: [0, 0.01, 0.12],
  left_side: [0.15, 0.2, 0.07],
  right_side: [-0.15, 0.2, 0.07],
  upper_back: [0, 0.55, -0.1],
  lower_back: [0, 0.2, -0.14],
  arm: [0.33, 0.45, 0.02],
  leg: [0.1, -0.45, 0.1],
  other: [0, 0, 0],
} satisfies Record<BodyRegion, [number, number, number]>

export function regionAt(x: number, y: number, z: number): BodyRegion {
  const ax = Math.abs(x)
  if (y > 0.77) return 'head'
  if (y > 0.66) return ax < 0.13 ? 'neck' : 'arm'
  if (y > 0.02 && ax > 0.24) return 'arm'
  if (y < -0.1) return 'leg'
  if (z < 0 && y > 0.4) return 'upper_back'
  if (z < 0 && y > -0.1) return 'lower_back'
  if (y > 0.4) return 'chest'
  if (y < 0.05) return 'pelvis'
  if (ax > 0.1) return x > 0 ? 'left_side' : 'right_side'
  return y > 0.27 ? 'upper_abdomen' : 'lower_abdomen'
}

export function regionPoint(region: BodyRegion): BodyPoint {
  const [x, y, z] = anchors[region]
  return { region, x, y, z }
}

export function regionLabel(t: Strings, region: BodyRegion) {
  return {
    head: t.bodyHead,
    neck: t.bodyNeck,
    upper_abdomen: t.bodyUpperAbdomen,
    pelvis: t.bodyPelvis,
    upper_back: t.bodyUpperBack,
    arm: t.bodyArm,
    leg: t.bodyLeg,
    chest: t.bodyChest,
    lower_abdomen: t.bodyAbdomen,
    left_side: t.bodyLeft,
    right_side: t.bodyRight,
    lower_back: t.bodyBack,
    other: t.bodyMarked,
  }[region]
}

function Body({ onSelect, point, onReady }: { onSelect?: (point: BodyPoint) => void; point: BodyPoint | null; onReady: (ready: boolean) => void }) {
  const model = useLoader(GLTFLoader, use(source))
  const geometry = useMemo(() => {
    const first = model.scene.children[0] as Mesh
    first.geometry.computeVertexNormals()
    return first.geometry
  }, [model])
  useEffect(() => {
    onReady(true)
    return () => onReady(false)
  }, [onReady])
  const mark = useMemo(() => {
    if (!point) return null
    const side = point.z < 0 ? -1 : 1
    const origin = new Vector3(point.x, point.y, 2 * side)
    const ray = new Raycaster(origin, new Vector3(0, 0, -side))
    const hit = ray.intersectObject(model.scene.children[0])[0]
    return hit ? hit.point.addScaledVector(hit.face?.normal ?? new Vector3(0, 0, side), 0.02) : new Vector3(point.x, point.y, point.z)
  }, [model, point])
  const select = (event: ThreeEvent<MouseEvent>) => {
    if (!onSelect || event.delta > 5) return
    event.stopPropagation()
    const region = regionAt(event.point.x, event.point.y, event.point.z)
    const location = event.point.clone().addScaledVector(event.face?.normal ?? new Vector3(), 0.016)
    onSelect({ region, x: location.x, y: Math.max(-1, Math.min(1, location.y)), z: location.z })
  }
  return (
    <>
      <mesh geometry={geometry} dispose={null} onClick={select}>
        <meshStandardMaterial color="#8aa58a" roughness={0.85} />
      </mesh>
      {mark && (
        <mesh position={mark}>
          <sphereGeometry args={[0.048, 16, 12]} />
          <meshStandardMaterial color="#a94a32" emissive="#a94a32" emissiveIntensity={0.24} />
        </mesh>
      )}
    </>
  )
}

export type BodyZoom = { direction: 'in' | 'out' }

function Rotate({ back, zoom }: { back: boolean; zoom?: BodyZoom | null }) {
  const { camera, gl, invalidate, size } = useThree()
  const [orbit, setOrbit] = useState<OrbitControls | null>(null)
  const lastZoom = useRef<BodyZoom | null>(null)
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !size.width || !size.height) return
    const horizontalFit = 2 * Math.atan((0.72 * size.height) / (3.2 * size.width)) * 180 / Math.PI
    camera.fov = Math.max(42, horizontalFit)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, invalidate, size.height, size.width])
  useEffect(() => {
    camera.position.set(0, 0, back ? -3.2 : 3.2)
    const controls = new OrbitControls(camera, gl.domElement)
    controls.enablePan = false
    controls.minDistance = 0.8
    controls.maxDistance = 5
    controls.minPolarAngle = Math.PI * 0.32
    controls.maxPolarAngle = Math.PI * 0.69
    controls.addEventListener('change', () => invalidate())
    controls.update()
    setOrbit(controls)
    invalidate()
    return () => { controls.dispose() }
  }, [back, camera, gl, invalidate])
  useEffect(() => {
    if (!zoom || !orbit || lastZoom.current === zoom) return
    lastZoom.current = zoom
    const offset = camera.position.clone().sub(orbit.target)
    const distance = offset.length() * (zoom.direction === 'in' ? 0.8 : 1.25)
    camera.position.copy(orbit.target).add(offset.setLength(Math.min(orbit.maxDistance, Math.max(orbit.minDistance, distance))))
    orbit.update()
    invalidate()
  }, [camera, invalidate, orbit, zoom])
  return null
}

export function BodyMap({ point, back, t, onSelect, zoom }: {
  point: BodyPoint | null
  back: boolean
  t: Strings
  onSelect?: (point: BodyPoint) => void
  zoom?: BodyZoom | null
}) {
  const [ready, setReady] = useState(false)
  return (
    <div className="body-stage nodrag nopan nowheel" role="group" aria-label={t.bodyMap} data-model-ready={ready}>
      <Canvas camera={{ position: [0, 0, 3.2], fov: 42 }} dpr={[1, 1.5]} frameloop="demand" fallback={<span>{t.bodyChoose}</span>}>
        <ambientLight intensity={1.8} />
        <directionalLight position={[2, 4, 4]} intensity={2.15} />
        <directionalLight position={[-3, 0, -4]} intensity={1.4} />
        <Rotate back={back} zoom={zoom} />
        <Suspense fallback={null}>
          <Body onSelect={onSelect} point={point} onReady={setReady} />
        </Suspense>
      </Canvas>
    </div>
  )
}
