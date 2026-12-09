import { useEffect, useRef, useState } from 'react'
import {
  AmbientLight, Box3, BufferGeometry, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight,
  Line, LineBasicMaterial, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { AnatomyFocus, AnatomyModel } from '../lib/anatomy'
import { anatomyModels } from '../lib/anatomy'
import { useApp } from '../state'

export type StageSketches = Map<string, Vector3[][]>
export type AnatomyTool = 'draw' | 'orbit' | 'erase'
export type StageAction = { kind: 'rotate' | 'zoom_in' | 'zoom_out' | 'undo' | 'clear' | 'mark'; focus?: AnatomyFocus }
type PackedModel = [number, string, string, number[][]]

const models = new Map<string, Promise<PackedModel>>()
export function prepareAnatomyModel(model: AnatomyModel | 'organs'): Promise<PackedModel> {
  const cached = models.get(model)
  if (cached) return cached
  const path = new URL(import.meta.env.BASE_URL + 'anatomy/' + model + '.json', location.origin)
  const pending: Promise<PackedModel> = fetch(path).then(response => {
    if (!response.ok) throw new Error('Model unavailable')
    return response.json()
  }).catch(error => {
    models.delete(model)
    throw error
  })
  models.set(model, pending)
  return pending
}

function decode(text: string) {
  return Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer
}

export function referenceMeshes([scale, vertices, faces, palette]: PackedModel) {
  const coordinates = Float32Array.from(new Int16Array(decode(vertices)), value => value / scale)
  const triplets = new Uint16Array(decode(faces))
  const parts = palette.map(() => [] as number[])
  for (let i = 0; i < triplets.length; i += 4) parts[triplets[i + 3]].push(triplets[i], triplets[i + 1], triplets[i + 2])
  return parts.map((triangles, group) => {
    const vertices: number[] = []
    const indexes: number[] = []
    const ids = new Map<number, number>()
    for (const point of triangles) {
      let index = ids.get(point)
      if (index === undefined) {
        index = ids.size
        ids.set(point, index)
        vertices.push(coordinates[point * 3], coordinates[point * 3 + 1], coordinates[point * 3 + 2])
      }
      indexes.push(index)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geometry.setIndex(indexes)
    geometry.computeVertexNormals()
    const [r, g, b] = palette[group]
    const color = (r << 16) | (g << 8) | b
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: .56 }))
    mesh.userData.baseColor = color
    return mesh
  })
}

const focusGroups: Record<AnatomyFocus, number[]> = { uterus: [1], ovaries: [2, 3], bladder: [6] }
const handColor = '#ffc774'
const sakhiColor = '#dafaaf'

function inkStroke(color: string) {
  return new Line(new BufferGeometry(), new LineBasicMaterial({ color, depthTest: false, depthWrite: false }))
}

function disposeInk(stroke: Line) {
  stroke.removeFromParent()
  stroke.geometry.dispose()
  ;(stroke.material as LineBasicMaterial).dispose()
}

export function AnatomyStage({ model, tool, action, sketches, sketchKey, zoomLabels, bottom }: {
  model: AnatomyModel
  tool: AnatomyTool
  action: StageAction | null
  sketches: StageSketches
  sketchKey: string
  zoomLabels?: boolean
  bottom?: string
}) {
  const { t } = useApp()
  const host = useRef<HTMLDivElement>(null)
  const doAction = useRef<(command: StageAction) => void>(() => undefined)
  const setTool = useRef<(tool: AnatomyTool) => void>(() => undefined)
  const toolRef = useRef(tool)
  toolRef.current = tool
  const actionRef = useRef(action)
  actionRef.current = action
  const applied = useRef<StageAction | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const container = host.current
    if (!container) return
    let active = true
    let cleanUp: () => void = () => undefined
    setStatus('loading')
    void prepareAnatomyModel(model).then(data => {
      if (!active) return
      let renderer: WebGLRenderer
      try {
        renderer = new WebGLRenderer({ antialias: true, alpha: true })
      } catch {
        setStatus('error')
        return
      }
      const canvas = renderer.domElement
      canvas.setAttribute('role', 'img')
      canvas.setAttribute('aria-label', container.getAttribute('aria-label') ?? '')
      container.append(canvas)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65))
      renderer.outputColorSpace = SRGBColorSpace
      const scene = new Scene()
      const camera = new PerspectiveCamera(39, 1, .08, 25)
      camera.position.set(.95, .48, 3.93)
      const controls = new OrbitControls(camera, canvas)
      controls.enablePan = false
      controls.minDistance = 1.85
      controls.maxDistance = 6.2
      controls.update()

      scene.add(new AmbientLight('#eff7ea', .56), new HemisphereLight('#fff3e3', '#6b8a77', 1.03))
      const key = new DirectionalLight('#fff5e8', 2.15)
      key.position.set(-2, 4, 6)
      const rim = new DirectionalLight('#d2edc1', 1.13)
      rim.position.set(3, 1, -4)
      scene.add(key, rim)
      const surfaces = referenceMeshes(data)
      const modelGroup = new Group()
      modelGroup.add(...surfaces)
      scene.add(modelGroup)
      const hand: Line[] = []
      const saved = sketches.get(sketchKey) ?? []
      sketches.set(sketchKey, saved)
      let ai: Line | null = null
      let aiFrame = 0
      let drawFrame = 0
      let pointer: number | null = null
      let path: Vector3[] = []
      const ray = new Raycaster()
      const ndc = new Vector2()

      function paint() {
        if (!active || drawFrame) return
        drawFrame = requestAnimationFrame(() => {
          drawFrame = 0
          if (active) renderer.render(scene, camera)
        })
      }
      function resize() {
        const { clientWidth: width, clientHeight: height } = container!
        if (!width || !height) return
        renderer.setSize(width, height)
        camera.aspect = width / height
        const horizontalFit = 2 * Math.atan(1.31 / (3.93 * Math.min(1, camera.aspect))) * 180 / Math.PI
        camera.fov = Math.max(39, horizontalFit)
        camera.updateProjectionMatrix()
        paint()
      }
      const observer = new ResizeObserver(resize)
      observer.observe(container)
      controls.addEventListener('change', paint)
      function hit(event: PointerEvent) {
        const box = canvas.getBoundingClientRect()
        if (!box.width || !box.height) return
        ndc.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2)
        ray.setFromCamera(ndc, camera)
        return ray.intersectObjects(surfaces, false)[0]?.point
      }
      function addHandStroke(points: Vector3[]) {
        const stroke = inkStroke(handColor)
        const buffer = new Float32BufferAttribute(new Float32Array(240 * 3), 3)
        points.forEach((point, index) => buffer.setXYZ(index, point.x, point.y, point.z))
        stroke.geometry.setAttribute('position', buffer)
        stroke.geometry.setDrawRange(0, points.length)
        stroke.frustumCulled = false
        stroke.renderOrder = 2
        hand.push(stroke)
        scene.add(stroke)
      }
      const removeLastMark = () => {
        const stroke = hand.pop()
        if (stroke) disposeInk(stroke)
        saved.pop()
      }
      saved.forEach(addHandStroke)
      function start(event: PointerEvent) {
        if (pointer !== null || toolRef.current === 'orbit') return
        const point = hit(event)
        if (!point) return
        if (toolRef.current === 'erase') {
          removeLastMark()
          paint()
          return
        }
        pointer = event.pointerId
        canvas.setPointerCapture(pointer)
        path = [point, point.clone().addScalar(.002)]
        addHandStroke(path)
        saved.push(path)
        if (hand.length > 36) {
          const oldest = hand.shift()
          if (oldest) disposeInk(oldest)
          saved.shift()
        }
        paint()
      }
      function move(event: PointerEvent) {
        if (pointer !== event.pointerId || path.length >= 240) return
        const point = hit(event)
        if (!point || point.distanceTo(path[path.length - 1]) < .012) return
        path.push(point)
        const stroke = hand.at(-1)
        if (!stroke) return
        const attribute = stroke.geometry.attributes.position
        attribute.setXYZ(path.length - 1, point.x, point.y, point.z)
        attribute.needsUpdate = true
        stroke.geometry.setDrawRange(0, path.length)
        paint()
      }
      function end(event: PointerEvent) {
        if (pointer === event.pointerId) pointer = null
      }
      function clearAi() {
        cancelAnimationFrame(aiFrame)
        if (ai) disposeInk(ai)
        ai = null
        for (const surface of surfaces) surface.material.color.setHex(surface.userData.baseColor as number)
      }
      function mark(focus?: AnatomyFocus) {
        clearAi()
        if (focus && model !== 'overview' && model !== focus) return
        const indexes = model === 'overview' && focus ? focusGroups[focus] : surfaces.map((_, index) => index)
        const bounds = new Box3()
        surfaces.forEach((surface, index) => {
          if (indexes.includes(index)) bounds.expandByObject(surface)
          else surface.material.color.multiplyScalar(.57)
        })
        if (bounds.isEmpty()) return
        const center = bounds.getCenter(new Vector3())
        const extent = bounds.getSize(new Vector3())
        const horizontal = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
        const vertical = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
        const toward = camera.position.clone().sub(center).normalize()
        const projectedSize = Math.max(extent.x, extent.y, extent.z)
        center.addScaledVector(toward, projectedSize * .28)
        const screen = center.clone().project(camera)
        const depth = -center.clone().applyMatrix4(camera.matrixWorldInverse).z
        const halfHeight = depth * Math.tan(camera.fov * Math.PI / 360)
        const visibleRadius = Math.min(
          (.94 - Math.abs(screen.x)) * halfHeight * camera.aspect,
          (.94 - Math.abs(screen.y)) * halfHeight / .76,
        )
        const radius = Math.max(.06, Math.min(projectedSize * .59, visibleRadius / 1.06))
        const points = Array.from({ length: 43 }, (_, index) => {
          const angle = index / 42 * Math.PI * 2
          const roughRadius = (1 + .053 * Math.sin(angle * 7)) * radius
          return center.clone().addScaledVector(horizontal, Math.cos(angle) * roughRadius)
            .addScaledVector(vertical, Math.sin(angle) * roughRadius * .76)
        })
        const stroke = inkStroke(sakhiColor)
        stroke.geometry.setFromPoints(points)
        stroke.renderOrder = 3
        scene.add(stroke)
        ai = stroke
        const startTime = performance.now()
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        function trace(now: number) {
          if (!active || ai !== stroke) return
          const amount = reduce ? 1 : Math.min(1, (now - startTime) / 530)
          stroke.geometry.setDrawRange(0, Math.max(2, Math.floor(points.length * amount)))
          paint()
          if (amount < 1) aiFrame = requestAnimationFrame(trace)
        }
        trace(startTime)
      }
      canvas.addEventListener('pointerdown', start)
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', end)
      canvas.addEventListener('lostpointercapture', end)
      setTool.current = next => { controls.enabled = next === 'orbit' }
      setTool.current(toolRef.current)
      doAction.current = command => {
        if (command.kind === 'mark') mark(command.focus)
        if (command.kind === 'rotate') {
          camera.position.applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 4)
          controls.update()
        }
        if (command.kind === 'zoom_in' || command.kind === 'zoom_out') {
          const range = camera.position.length() * (command.kind === 'zoom_in' ? .78 : 1.28)
          camera.position.setLength(Math.max(controls.minDistance, Math.min(range, controls.maxDistance)))
          controls.update()
        }
        if (command.kind === 'undo') removeLastMark()
        if (command.kind === 'clear') {
          hand.splice(0).forEach(disposeInk)
          saved.splice(0)
          clearAi()
        }
        paint()
      }
      resize()
      setStatus('ready')
      if (actionRef.current && applied.current !== actionRef.current) {
        applied.current = actionRef.current
        doAction.current(actionRef.current)
      }
      cleanUp = () => {
        cancelAnimationFrame(drawFrame)
        observer.disconnect()
        controls.dispose()
        clearAi()
        hand.forEach(disposeInk)
        surfaces.forEach(surface => { surface.geometry.dispose(); surface.material.dispose() })
        renderer.dispose()
        renderer.forceContextLoss()
        canvas.remove()
        doAction.current = () => undefined
        setTool.current = () => undefined
      }
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false; cleanUp() }
  }, [model, sketchKey, sketches])

  useEffect(() => { setTool.current(tool) }, [tool])
  useEffect(() => {
    if (action && status === 'ready' && applied.current !== action) {
      applied.current = action
      doAction.current(action)
    }
  }, [action, status])

  return (
    <div className="anatomy-viewport" data-model={model} data-status={status}>
      <div ref={host} className="anatomy-canvas" aria-label={t[anatomyModels[model]]} />
      {status !== 'ready' && <p role="status">{status === 'loading' ? t.statusThinking : t.anatomyUnavailable}</p>}
      {zoomLabels && status === 'ready' && <span className="anatomy-reference">{bottom ?? t.anatomyReference}</span>}
    </div>
  )
}
