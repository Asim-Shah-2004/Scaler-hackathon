import { Capacitor, registerPlugin } from '@capacitor/core'
import { Canvas, type ThreeEvent, useLoader, useThree } from '@react-three/fiber'
import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import { Box3, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import asset from '../assets/body.glb?url'
import type { BodyMark, BodyPoint, BodyRegion } from '../lib/types'
import type { Strings } from '../lib/i18n'
import { prepareAnatomyModel, referenceMeshes } from './AnatomyStage'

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

export type Organ = 'uterus' | 'ovaries' | 'tubes' | 'bladder' | 'pelvis_bone' | 'heart' | 'breast' | 'kidneys'
const pelvicParts: Organ[] = ['pelvis_bone', 'uterus', 'ovaries', 'ovaries', 'tubes', 'tubes', 'bladder']
type Placement = { model: 'overview' | 'heart' | 'urinary' | 'breast'; center: number[]; width: number; parts: Organ[]; female?: boolean; male?: boolean; mirror?: boolean }
const placements: Placement[] = [
  { model: 'overview', center: [0, 0.035, 0.01], width: 0.36, parts: pelvicParts, female: true },
  { model: 'heart', center: [0.035, 0.5, 0.03], width: 0.15, parts: ['heart'] },
  { model: 'urinary', center: [0, 0.14, -0.02], width: 0.18, parts: ['kidneys', 'kidneys', 'kidneys', 'kidneys', 'bladder'] },
  { model: 'breast', center: [0.085, 0.43, 0.07], width: 0.1, parts: ['breast'], female: true },
  { model: 'breast', center: [-0.085, 0.43, 0.07], width: 0.1, parts: ['breast'], female: true, mirror: true },
]
const insideRegions: BodyRegion[] = ['chest', 'upper_abdomen', 'lower_abdomen', 'pelvis', 'left_side', 'right_side', 'lower_back']
const severityColor = ['#e2b84f', '#e2b84f', '#df9a4b', '#d87a45', '#c4614e', '#a63c2c']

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

export function markPoint(mark: BodyMark): BodyPoint {
  return mark.x == null || mark.y == null || mark.z == null ? regionPoint(mark.region) : { region: mark.region, x: mark.x, y: mark.y, z: mark.z }
}

export function showsInside(region?: BodyRegion | null) {
  return !!region && insideRegions.includes(region)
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

function surface(model: Mesh, point: BodyPoint) {
  const side = point.z < 0 ? -1 : 1
  const ray = new Raycaster(new Vector3(point.x, point.y, 2 * side), new Vector3(0, 0, -side))
  const hit = ray.intersectObject(model)[0]
  return hit ? hit.point.addScaledVector(hit.face?.normal ?? new Vector3(0, 0, side), 0.012) : new Vector3(point.x, point.y, point.z)
}

function Organs({ visible, highlight, onPick, female }: { visible: boolean; highlight?: Organ | null; onPick?: (organ: Organ, point: Vector3) => void; female: boolean }) {
  const { invalidate } = useThree()
  const [groups, setGroups] = useState<{ group: Group; meshes: Mesh[]; parts: Organ[] }[]>([])
  useEffect(() => {
    let active = true
    const built: { group: Group; meshes: Mesh[]; parts: Organ[] }[] = []
    void Promise.all(placements.filter(place => female || !place.female).map(async place => {
      const meshes = referenceMeshes(await prepareAnatomyModel(place.model))
      const group = new Group()
      group.add(...meshes)
      const box = new Box3().setFromObject(group)
      const size = box.getSize(new Vector3())
      const scale = place.width / Math.max(size.x, 0.001)
      group.scale.set(place.mirror ? -scale : scale, scale, scale)
      group.position.set(...(place.center as [number, number, number])).sub(box.getCenter(new Vector3()).multiplyScalar(scale))
      meshes.forEach((mesh, index) => { mesh.userData.organ = place.parts[index] ?? place.parts[0] })
      built.push({ group, meshes, parts: place.parts })
    })).then(() => { if (active) { setGroups(built); invalidate() } }).catch(() => undefined)
    return () => {
      active = false
      built.forEach(({ meshes }) => meshes.forEach(mesh => { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose() }))
    }
  }, [female, invalidate])
  useEffect(() => {
    groups.forEach(({ meshes }) => meshes.forEach(mesh => {
      const material = mesh.material as MeshStandardMaterial
      const lit = !highlight || mesh.userData.organ === highlight
      material.color.setHex(mesh.userData.baseColor as number)
      if (!lit) material.color.multiplyScalar(0.55)
      material.emissive.setHex(lit && highlight ? 0x5a2a1c : 0)
      material.transparent = !lit
      material.opacity = lit ? 1 : 0.18
      material.needsUpdate = true
    }))
    invalidate()
  }, [groups, highlight, invalidate])
  const pick = (event: ThreeEvent<MouseEvent>) => {
    if (!onPick || event.delta > 5 || !visible) return
    event.stopPropagation()
    onPick(event.object.userData.organ as Organ, event.point)
  }
  return <>{groups.map(({ group }, index) => <primitive key={index} object={group} visible={visible} onClick={pick} />)}</>
}

function Body({ onSelect, point, marks, inside, fresh, onReady }: {
  onSelect?: (point: BodyPoint) => void
  point: BodyPoint | null
  marks: BodyMark[]
  inside: boolean
  fresh?: string | null
  onReady: (ready: boolean) => void
}) {
  const model = useLoader(GLTFLoader, use(source))
  const { invalidate } = useThree()
  const first = model.scene.children[0] as Mesh
  const geometry = useMemo(() => {
    first.geometry.computeVertexNormals()
    return first.geometry
  }, [first])
  const skin = useRef<MeshStandardMaterial>(null)
  const pulse = useRef<Mesh>(null)
  useEffect(() => {
    onReady(true)
    const frame = requestAnimationFrame(() => invalidate())
    return () => { cancelAnimationFrame(frame); onReady(false) }
  }, [invalidate, onReady])
  useEffect(() => {
    const material = skin.current
    if (!material) return
    const target = inside ? 0.22 : 1
    const from = material.opacity
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const amount = Math.min(1, (now - start) / 450)
      material.opacity = from + (target - from) * amount
      const see = material.opacity < 0.99
      if (see !== material.transparent) {
        material.transparent = see
        material.depthWrite = !see
        material.needsUpdate = true
      }
      invalidate()
      if (amount < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [inside, invalidate])
  const dots = useMemo(() => marks.map(mark => ({ mark, at: surface(first, markPoint(mark)) })), [first, marks])
  const selected = useMemo(() => point && surface(first, point), [first, point])
  useEffect(() => { invalidate() }, [dots, selected, inside, invalidate])
  useEffect(() => {
    if (!fresh) return
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const phase = (now - start) / 1000
      if (pulse.current) pulse.current.scale.setScalar(1 + 1.6 * Math.abs(Math.sin(phase * Math.PI)))
      invalidate()
      if (phase < 3) frame = requestAnimationFrame(step)
      else if (pulse.current) pulse.current.scale.setScalar(1)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [fresh, invalidate])
  const select = (event: ThreeEvent<MouseEvent>) => {
    if (!onSelect || event.delta > 5) return
    if (inside && event.intersections.some(hit => hit.object.userData.organ && hit.object.visible !== false)) return
    event.stopPropagation()
    const region = regionAt(event.point.x, event.point.y, event.point.z)
    const location = event.point.clone().addScaledVector(event.face?.normal ?? new Vector3(), 0.016)
    onSelect({ region, x: location.x, y: Math.max(-1, Math.min(1, location.y)), z: location.z })
  }
  return (
    <>
      <mesh geometry={geometry} dispose={null} onClick={select} renderOrder={2}>
        <meshStandardMaterial ref={skin} color="#8aa58a" roughness={0.85} />
      </mesh>
      {dots.map(({ mark, at }) => (
        <mesh key={mark.id} position={at} ref={mark.id === fresh ? pulse : undefined} renderOrder={3}>
          <sphereGeometry args={[(inside ? 0.45 : 1) * (0.014 + 0.003 * (mark.severity ?? 2)), 16, 12]} />
          <meshStandardMaterial color={severityColor[mark.severity ?? 2]} emissive={severityColor[mark.severity ?? 2]} emissiveIntensity={0.45} depthTest={!inside} />
        </mesh>
      ))}
      {selected && (
        <mesh position={selected} renderOrder={4}>
          <torusGeometry args={[inside ? 0.022 : 0.03, inside ? 0.003 : 0.006, 8, 32]} />
          <meshBasicMaterial color="#365333" depthTest={false} />
        </mesh>
      )}
    </>
  )
}

export type BodyZoom = { direction: 'in' | 'out' }

function Camera({ back, zoom, focus }: { back: boolean; zoom?: BodyZoom | null; focus?: BodyPoint | null }) {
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
    controls.minDistance = 0.45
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
    if (!orbit) return
    const pelvic = focus && (focus.region === 'pelvis' || focus.region === 'lower_abdomen')
    const target = focus ? new Vector3(pelvic ? 0 : focus.x * 0.6, (pelvic ? 0.02 : focus.y) - 0.1, 0.02) : new Vector3()
    const side = focus ? (focus.z < 0 ? -1 : 1) : back ? -1 : 1
    const position = focus ? target.clone().add(new Vector3(0.14 * side, 0.06, (pelvic ? 0.75 : insideRegions.includes(focus.region) ? 1.0 : 1.35) * side)) : new Vector3(0, 0, 3.2 * side)
    const fromTarget = orbit.target.clone()
    const fromPosition = camera.position.clone()
    const start = performance.now()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const step = (now: number) => {
      const linear = reduce ? 1 : Math.min(1, (now - start) / 700)
      const eased = 1 - Math.pow(1 - linear, 3)
      orbit.target.lerpVectors(fromTarget, target, eased)
      camera.position.lerpVectors(fromPosition, position, eased)
      orbit.update()
      invalidate()
      if (linear < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [focus, orbit])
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

export function BodyMap({ point, back, t, onSelect, zoom, marks = [], focus, inside = false, organ, onOrgan, fresh, still, female = true }: {
  point: BodyPoint | null
  back: boolean
  t: Strings
  onSelect?: (point: BodyPoint) => void
  zoom?: BodyZoom | null
  marks?: BodyMark[]
  focus?: BodyPoint | null
  inside?: boolean
  organ?: Organ | null
  onOrgan?: (organ: Organ, point: BodyPoint) => void
  fresh?: string | null
  still?: boolean
  female?: boolean
}) {
  const [ready, setReady] = useState(false)
  return (
    <div className="body-stage nodrag nopan nowheel" role="group" aria-label={t.bodyMap} data-model-ready={ready}>
      <Canvas camera={{ position: [0, 0, 3.2], fov: 42 }} dpr={[1, 1.5]} frameloop="demand" gl={{ preserveDrawingBuffer: !!still }} fallback={<span>{t.bodyChoose}</span>}>
        <ambientLight intensity={1.8} />
        <directionalLight position={[2, 4, 4]} intensity={2.15} />
        <directionalLight position={[-3, 0, -4]} intensity={1.4} />
        <Camera back={back} zoom={zoom} focus={focus} />
        <Suspense fallback={null}>
          <Body onSelect={onSelect} point={point} marks={marks} inside={inside} fresh={fresh} onReady={setReady} />
          <Organs female={female} visible={inside} highlight={organ} onPick={onOrgan && ((name, at) => onOrgan(name, { region: regionAt(at.x, at.y, at.z), x: at.x, y: at.y, z: at.z }))} />
        </Suspense>
      </Canvas>
    </div>
  )
}
