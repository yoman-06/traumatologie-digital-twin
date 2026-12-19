import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Box, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { OrthoMode, SimulationExecution, SimulationPlan } from '../types/simulation'

const roomModelPath = '/models/ORTHOALIGN_AI_ROOM.glb'
const wallImagePath = '/images/maquette-screen.png'
const wallImageAspect = 565 / 334
const maquetteModelPath = '/models/ORTHOALIGN_AI_P6_Hexapode_Fixe_XZ_optimized.glb'
const cameraServer = 'http://localhost:5000'
type MedicalFinish = { color: string; roughness: number; metalness: number }
type SimulationBaseTransform = { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }
type CameraView = {
  position: THREE.Vector3
  target: THREE.Vector3
  near: number
  far: number
  minDistance: number
  maxDistance: number
}

function finishForMaterial(name: string): MedicalFinish | null {
  if (/^Main Walls\b/i.test(name)) return { color: '#F3F5F2', roughness: 0.94, metalness: 0 }
  if (/^Warm White Matte Hospital Ceiling$/i.test(name)) return { color: '#FAFBFC', roughness: 0.97, metalness: 0 }
  if (/^Warm Light Grey Anti-Slip Hospital Flooring$/i.test(name)) return { color: '#E1E7E9', roughness: 0.96, metalness: 0 }
  if (/^West Cabinet \| Soft White Fronts$/i.test(name)) return { color: '#DCE8E4', roughness: 0.68, metalness: 0 }
  if (/^West Cabinet \| Porcelain Grey$/i.test(name)) return { color: '#E3EBE8', roughness: 0.72, metalness: 0 }
  if (/^West Cabinet \| Solid Surface Countertop$/i.test(name)) return { color: '#E1E7E9', roughness: 0.7, metalness: 0 }
  if (/^vinyle_bleu\.001$/i.test(name)) return { color: '#63869A', roughness: 0.9, metalness: 0 }
  if (/Clinical Green Detail|Clinical Soft Green Accent|Soft Green Controls|^teal(?:\.\d+)?$|sterile teal drape|folded blue green textile/i.test(name)) {
    return { color: '#55AEB5', roughness: 0.72, metalness: 0 }
  }
  if (/HD \| Coton casaques|tenue turquoise sombre/i.test(name)) return { color: '#07536B', roughness: 0.88, metalness: 0 }
  if (/brushed stainless|satin stainless|stainless steel|satin alloy|anodized equipment rail|metal poli|polished metal|\bsteel(?:\.\d+)?$|\bchrome(?:\.\d+)?$/i.test(name)) {
    return { color: '#B8C8CF', roughness: 0.5, metalness: 0.32 }
  }
  if (/porcelain white|clinical white housing|warm white powder coat|matte white trim/i.test(name)) {
    return { color: '#F3F5F2', roughness: 0.68, metalness: 0 }
  }
  return null
}

function applyMedicalPalette(root: THREE.Object3D, createdMaterials: Set<THREE.Material>) {
  const clones = new WeakMap<THREE.Material, THREE.Material>()
  const cloneWithFinish = (material: THREE.Material, finish: MedicalFinish) => {
    const clone = material.clone()
    if (clone instanceof THREE.MeshStandardMaterial) {
      clone.color.set(finish.color)
      clone.roughness = finish.roughness
      clone.metalness = finish.metalness
      clone.needsUpdate = true
    }
    createdMaterials.add(clone)
    return clone
  }

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const objectFinish = object.name === 'Zone_bleue_table_arrondie'
      ? { color: '#63869A', roughness: 0.93, metalness: 0 }
      : object.name === 'Wall_Right_East_Dashboard'
        ? { color: '#C7D0D5', roughness: 0.86, metalness: 0 }
        : null
    const apply = (material: THREE.Material) => {
      if (objectFinish) return cloneWithFinish(material, objectFinish)
      const finish = finishForMaterial(material.name)
      if (!finish) return material
      const existingClone = clones.get(material)
      if (existingClone) return existingClone
      const clone = cloneWithFinish(material, finish)
      clones.set(material, clone)
      return clone
    }
    object.material = Array.isArray(object.material) ? object.material.map(apply) : apply(object.material)
  })
}

function easeInOut(t: number) {
  return t * t * (3 - 2 * t)
}

function matrixFromRows(rows: number[][]): THREE.Matrix4 | null {
  const a = rows.flat()
  if (a.length !== 16) return null
  const matrix = new THREE.Matrix4()
  matrix.set(
    a[0], a[1], a[2], a[3],
    a[4], a[5], a[6], a[7],
    a[8], a[9], a[10], a[11],
    a[12], a[13], a[14], a[15],
  )
  return matrix
}

export type ThreeViewportHandle = {
  setNavigationMode: (mode: 'rotate' | 'move') => void
  zoom: (factor: number) => void
  reset: () => void
  focusScreen: () => void
  resetSimulation: () => void
}
type CameraStats = { frames_received: number; fps: number; last_frame_timestamp: string }
type Props = {
  mode: OrthoMode
  plan: SimulationPlan | null
  execution: SimulationExecution | null
  onReadyChange: (ready: boolean) => void
  onCameraStart?: () => void
  onCameraStop?: () => void
  onCameraStats?: (stats: CameraStats) => void
}

const ThreeViewport = forwardRef<ThreeViewportHandle, Props>(function ThreeViewport(
  { mode, plan, execution, onReadyChange, onCameraStart, onCameraStop, onCameraStats }, ref,
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const initialPosition = useRef(new THREE.Vector3())
  const initialTarget = useRef(new THREE.Vector3())
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [message, setMessage] = useState('Chargement de la salle opératoire…')

  const cameraStartRef = useRef(onCameraStart)
  cameraStartRef.current = onCameraStart
  const cameraStopRef = useRef(onCameraStop)
  cameraStopRef.current = onCameraStop
  const cameraStatsRef = useRef(onCameraStats)
  cameraStatsRef.current = onCameraStats
  const stopCameraRef = useRef<(() => void) | null>(null)
  const focusScreenRef = useRef<(() => void) | null>(null)
  const resetViewRef = useRef<(() => void) | null>(null)
  const simNodesRef = useRef<Record<string, THREE.Object3D>>({})
  const simHomeRef = useRef<Record<string, SimulationBaseTransform>>({})
  const simFrameRef = useRef<number | null>(null)
  const simTokenRef = useRef(0)
  const startedExecutionRef = useRef<string | null>(null)
  // État initial du plan courant (home ou fracture aléatoire) pour pouvoir
  // réinitialiser la maquette sans perdre la fracture affichée.
  const simInitialTransformsRef = useRef<Record<string, number[][]> | null>(null)

  const applySimulationTransforms = useCallback((transforms?: Record<string, number[][]> | null) => {
    if (!transforms) return
    for (const [name, rows] of Object.entries(transforms)) {
      const object = simNodesRef.current[name]
      const matrix = matrixFromRows(rows)
      if (!object || !matrix) continue
      const position = new THREE.Vector3()
      const quaternion = new THREE.Quaternion()
      const scale = new THREE.Vector3()
      matrix.decompose(position, quaternion, scale)
      object.position.copy(position)
      object.quaternion.copy(quaternion)
      object.scale.copy(scale)
    }
  }, [])

  const resetSimulation = useCallback(() => {
    simTokenRef.current += 1
    if (simFrameRef.current !== null) {
      cancelAnimationFrame(simFrameRef.current)
      simFrameRef.current = null
    }
    for (const [name, base] of Object.entries(simHomeRef.current)) {
      const object = simNodesRef.current[name]
      if (!object) continue
      object.position.copy(base.position)
      object.quaternion.copy(base.quaternion)
      object.scale.copy(base.scale)
    }
    // Une fracture aléatoire en attente reste visible après un reset.
    applySimulationTransforms(simInitialTransformsRef.current)
  }, [applySimulationTransforms])

  useImperativeHandle(ref, () => ({
    setNavigationMode: (navigationMode) => { const controls = controlsRef.current; if (controls) controls.mouseButtons.LEFT = navigationMode === 'rotate' ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN },
    zoom: (factor) => { const camera = cameraRef.current; const controls = controlsRef.current; if (camera && controls) { camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target); controls.update() } },
    reset: () => {
      if (resetViewRef.current) {
        resetViewRef.current()
      } else {
        stopCameraRef.current?.()
        const camera = cameraRef.current
        const controls = controlsRef.current
        if (camera && controls) { camera.position.copy(initialPosition.current); controls.target.copy(initialTarget.current); controls.update() }
      }
    },
    focusScreen: () => { focusScreenRef.current?.() },
    resetSimulation,
  }), [resetSimulation])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    const simMode = mode === 'simulation'
    setStatus('loading')
    setMessage(simMode ? 'Chargement de la salle et de la maquette 3D…' : 'Chargement de la salle opératoire…')
    onReadyChange(false)
    simNodesRef.current = {}
    simHomeRef.current = {}
    simTokenRef.current += 1
    if (simFrameRef.current !== null) { cancelAnimationFrame(simFrameRef.current); simFrameRef.current = null }
    startedExecutionRef.current = null

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#EAF0F1')
    const initialFov = 48
    const camera = new THREE.PerspectiveCamera(initialFov, 1, 0.01, 10000)
    cameraRef.current = camera
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = simMode ? 1.1 : 1.08
    renderer.shadowMap.enabled = false
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.className = 'room-canvas'
    renderer.domElement.setAttribute('aria-label', simMode ? 'Vue 3D de la salle et de la maquette hexapode' : 'Vue 3D de la salle opératoire')
    host.appendChild(renderer.domElement)
    const controls = new OrbitControls(camera, renderer.domElement)
    controlsRef.current = controls
    controls.enableDamping = true
    controls.dampingFactor = 0.075
    controls.screenSpacePanning = true
    controls.enableRotate = true
    controls.enableZoom = true
    controls.enablePan = true
    controls.rotateSpeed = 0.8
    controls.zoomSpeed = 0.9
    controls.panSpeed = 0.85
    controls.minPolarAngle = 0.001
    controls.maxPolarAngle = Math.PI - 0.001
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE
    controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY
    controls.mouseButtons.RIGHT = THREE.MOUSE.PAN
    controls.minAzimuthAngle = -Infinity
    controls.maxAzimuthAngle = Infinity
    scene.add(new THREE.HemisphereLight(0xf8fbfa, 0xbecbca, 2.12))
    scene.add(new THREE.AmbientLight(0xffffff, 0.5))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.48)
    keyLight.position.set(4, 7, 7)
    scene.add(keyLight)
    const fillLight = new THREE.DirectionalLight(0xdaf0f1, 0.72)
    fillLight.position.set(-6, 4, -3)
    scene.add(fillLight)
    const frontFillLight = new THREE.DirectionalLight(0xffffff, 0.4)
    frontFillLight.position.set(-1, 4, 8)
    scene.add(frontFillLight)
    const paletteMaterials = new Set<THREE.Material>()

    let screenPlane: THREE.Mesh | null = null
    let imagePlane: THREE.Mesh | null = null
    let imageTexture: THREE.Texture | null = null
    let videoTexture: THREE.Texture | null = null
    let screenWidth = 0
    let screenHeight = 0
    let cameraActive = false
    let cameraSession = 0
    let frameCount = 0
    let lastTickCount = 0
    let lastTickTime = 0
    let lastFrameAt = 0
    let retryTimer: number | undefined
    let statsTimer: number | undefined
    let roomFrame: THREE.Group | null = null
    let maquetteFrame: THREE.Group | null = null
    let roomView: CameraView | null = null
    let maquetteView: CameraView | null = null

    const applyCameraView = (view: CameraView) => {
      const currentCamera = cameraRef.current
      const currentControls = controlsRef.current
      if (!currentCamera || !currentControls) return
      currentCamera.position.copy(view.position)
      currentCamera.near = view.near
      currentCamera.far = view.far
      currentCamera.updateProjectionMatrix()
      currentControls.target.copy(view.target)
      currentControls.minDistance = view.minDistance
      currentControls.maxDistance = view.maxDistance
      currentControls.update()
    }

    function pollCamera(id: number) {
      if (!cameraActive || id !== cameraSession) return
      const image = new Image()
      image.crossOrigin = 'anonymous'
      image.onload = () => {
        if (!cameraActive || id !== cameraSession) return
        if (videoTexture) { videoTexture.image = image; videoTexture.needsUpdate = true }
        if (screenPlane) screenPlane.visible = true
        frameCount += 1
        lastFrameAt = Date.now()
        retryTimer = window.setTimeout(() => pollCamera(id), 30)
      }
      image.onerror = () => {
        if (cameraActive && id === cameraSession) retryTimer = window.setTimeout(() => pollCamera(id), 1000)
      }
      image.src = `${cameraServer}/frame?t=${Date.now()}`
    }

    function startCamera() {
      if (cameraActive || !screenPlane) return
      cameraActive = true
      cameraSession += 1
      const id = cameraSession
      frameCount = 0
      lastTickCount = 0
      lastTickTime = Date.now()
      lastFrameAt = Date.now()
      screenPlane.visible = true
      if (imagePlane) imagePlane.visible = false
      cameraStartRef.current?.()
      pollCamera(id)
      statsTimer = window.setInterval(() => {
        if (!cameraActive) return
        const now = Date.now()
        const dt = (now - lastTickTime) / 1000
        const fps = dt > 0 ? (frameCount - lastTickCount) / dt : 0
        lastTickCount = frameCount
        lastTickTime = now
        cameraStatsRef.current?.({
          frames_received: frameCount,
          fps: Math.round(fps * 10) / 10,
          last_frame_timestamp: new Date(lastFrameAt || now).toISOString(),
        })
      }, 1000)
    }

    function stopCamera() {
      cameraActive = false
      cameraSession += 1
      if (retryTimer !== undefined) { window.clearTimeout(retryTimer); retryTimer = undefined }
      if (statsTimer !== undefined) { window.clearInterval(statsTimer); statsTimer = undefined }
      if (screenPlane) screenPlane.visible = false
      if (imagePlane) imagePlane.visible = true
      fetch(`${cameraServer}/stop`).catch(() => {})
      cameraStopRef.current?.()
    }

    function focusScreen() {
      const currentCamera = cameraRef.current
      const currentControls = controlsRef.current
      if (!currentCamera || !currentControls) return
      if (simMode) {
        if (!maquetteFrame || !maquetteView) return
        if (roomFrame) roomFrame.visible = false
        if (imagePlane) imagePlane.visible = false
        maquetteFrame.visible = true
        applyCameraView(maquetteView)
        return
      }
      if (!screenPlane || screenWidth <= 0 || screenHeight <= 0) return
      const target = screenPlane.position.clone()
      const verticalFov = THREE.MathUtils.degToRad(currentCamera.fov)
      const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * currentCamera.aspect)
      const distance = 1.15 * Math.max(
        screenHeight / (2 * Math.tan(verticalFov / 2)),
        screenWidth / (2 * Math.tan(horizontalFov / 2)),
      )
      currentCamera.position.set(target.x - distance, target.y, target.z)
      currentControls.target.copy(target)
      currentControls.update()
      startCamera()
    }

    function showOverview() {
      stopCamera()
      if (roomFrame) roomFrame.visible = true
      if (maquetteFrame) maquetteFrame.visible = false
      if (roomView) applyCameraView(roomView)
    }

    stopCameraRef.current = stopCamera
    focusScreenRef.current = focusScreen
    resetViewRef.current = showOverview

    let frame = 0
    const resize = () => {
      const width = Math.max(host.clientWidth, 1)
      const height = Math.max(host.clientHeight, 1)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    const animate = () => { frame = requestAnimationFrame(animate); controls.update(); renderer.render(scene, camera) }
    animate()

    const loadGltf = (path: string) => new Promise<THREE.Group>((resolve, reject) => {
      new GLTFLoader().load(path, (gltf) => resolve(gltf.scene), undefined, (error) => reject(error))
    })

    ;(async () => {
      try {
        const [roomModel, maquetteModel] = await Promise.all([
          loadGltf(roomModelPath),
          simMode ? loadGltf(maquetteModelPath) : Promise.resolve(null),
        ])
        if (disposed) return

        applyMedicalPalette(roomModel, paletteMaterials)
        let wallScreen: THREE.Mesh | null = null
        roomModel.traverse((object) => {
          if (!wallScreen && object instanceof THREE.Mesh && /Mur.*ecran.*panneau.*blanc/i.test(object.name)) wallScreen = object
        })

        const roomBounds = new THREE.Box3().setFromObject(roomModel)
        const roomSize = roomBounds.getSize(new THREE.Vector3())
        const roomCenter = roomBounds.getCenter(new THREE.Vector3())
        const roomSphere = roomBounds.getBoundingSphere(new THREE.Sphere())
        const roomMaxDimension = Math.max(roomSize.x, roomSize.y, roomSize.z)
        if (!Number.isFinite(roomMaxDimension) || roomMaxDimension <= 0) throw new Error('Dimensions de la salle invalides')
        roomFrame = new THREE.Group()
        roomFrame.position.copy(roomCenter).negate()
        roomFrame.add(roomModel)
        scene.add(roomFrame)

        const roomVerticalFov = THREE.MathUtils.degToRad(initialFov)
        const roomHorizontalFov = 2 * Math.atan(Math.tan(roomVerticalFov / 2) * camera.aspect)
        const roomHorizontalDistance = roomSize.x / (2 * Math.tan(roomHorizontalFov / 2))
        const roomVerticalDistance = roomSize.y / (2 * Math.tan(roomVerticalFov / 2))
        const roomDistance = Math.max(roomHorizontalDistance, roomVerticalDistance) * 1.12 + roomSize.z * 0.1
        const roomTarget = new THREE.Vector3(0, -Math.min(roomSize.y * 0.2, 0.55), 0)
        const roomCameraHeight = Math.max(roomSize.y * 0.26, 0.45)
        roomView = {
          position: new THREE.Vector3(0, roomTarget.y + roomCameraHeight, roomDistance),
          target: roomTarget,
          near: Math.max(roomMaxDimension / 10000, 0.001),
          far: roomMaxDimension * 100,
          minDistance: Math.max(roomSize.y * 0.38, roomSphere.radius * 0.2),
          maxDistance: roomDistance * 3.5,
        }
        initialPosition.current.copy(roomView.position)
        initialTarget.current.copy(roomView.target)

        if (wallScreen) {
          roomFrame.updateMatrixWorld(true)
          const screenBox = new THREE.Box3().setFromObject(wallScreen)
          const screenSize = screenBox.getSize(new THREE.Vector3())
          const screenCenter = screenBox.getCenter(new THREE.Vector3())

          // Image fixe de la maquette sur l'écran mural (vue d'ensemble des deux modes).
          const imageHeight = screenSize.y * 0.9
          const imageWidth = Math.min(imageHeight * wallImageAspect, screenSize.z * 0.95)
          imageTexture = new THREE.TextureLoader().load(wallImagePath)
          imageTexture.colorSpace = THREE.SRGBColorSpace
          imageTexture.minFilter = THREE.LinearFilter
          imageTexture.generateMipmaps = false
          const imageMaterial = new THREE.MeshBasicMaterial({ map: imageTexture, toneMapped: false })
          imagePlane = new THREE.Mesh(new THREE.PlaneGeometry(imageWidth, imageHeight), imageMaterial)
          imagePlane.position.set(screenBox.min.x - 0.055, screenCenter.y, screenCenter.z)
          imagePlane.rotation.y = -Math.PI / 2
          imagePlane.visible = true
          scene.add(imagePlane)

          if (!simMode) {
            screenHeight = screenSize.y * 0.9
            screenWidth = Math.min(screenHeight * 4 / 3, screenSize.z * 0.95)
            videoTexture = new THREE.Texture()
            videoTexture.minFilter = THREE.LinearFilter
            videoTexture.generateMipmaps = false
            const screenMaterial = new THREE.MeshBasicMaterial({ map: videoTexture })
            screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(screenWidth, screenHeight), screenMaterial)
            screenPlane.position.set(screenBox.min.x - 0.05, screenCenter.y, screenCenter.z)
            screenPlane.rotation.y = -Math.PI / 2
            screenPlane.visible = false
            scene.add(screenPlane)
          }
        } else if (!simMode) {
          console.warn('Écran mural introuvable dans le modèle de la salle.')
        }

        if (simMode && maquetteModel) {
          const nodes: Record<string, THREE.Object3D> = {}
          const home: Record<string, SimulationBaseTransform> = {}
          maquetteModel.traverse((object) => {
            if (!object.name) return
            nodes[object.name] = object
            home[object.name] = {
              position: object.position.clone(),
              quaternion: object.quaternion.clone(),
              scale: object.scale.clone(),
            }
          })
          const tint = (name: string, color: string, emissive: string, roughness: number, metalness: number, emissiveIntensity: number) => {
            const object = nodes[name]
            if (!(object instanceof THREE.Mesh)) return
            const apply = (material: THREE.Material) => {
              if (!(material instanceof THREE.MeshStandardMaterial)) return material
              const clone = material.clone()
              clone.color.set(color)
              clone.emissive.set(emissive)
              clone.emissiveIntensity = emissiveIntensity
              clone.roughness = roughness
              clone.metalness = metalness
              clone.needsUpdate = true
              paletteMaterials.add(clone)
              return clone
            }
            object.material = Array.isArray(object.material) ? object.material.map(apply) : apply(object.material)
          }
          // Os, palonniers et bielles sont les pièces qui doivent être lisibles pendant l'alignement.
          tint('T01', '#ead7a0', '#3b2b10', 0.55, 0.05, 0.35)
          tint('T02', '#ead7a0', '#3b2b10', 0.55, 0.05, 0.35)
          for (let i = 1; i <= 6; i++) {
            tint(`Palonnier_Stewart_${i}`, '#2cc7e9', '#073f4e', 0.35, 0.35, 0.35)
            tint(`P14_bielle_${i}`, '#55768d', '#0b1c26', 0.45, 0.5, 0.15)
            tint(`P15_bielle_${i}`, '#55768d', '#0b1c26', 0.45, 0.5, 0.15)
          }
          tint('Palonnier_translation', '#2cc7e9', '#073f4e', 0.35, 0.35, 0.35)
          simNodesRef.current = nodes
          simHomeRef.current = home

          const maquetteBounds = new THREE.Box3().setFromObject(maquetteModel)
          const maquetteSize = maquetteBounds.getSize(new THREE.Vector3())
          const maquetteCenter = maquetteBounds.getCenter(new THREE.Vector3())
          const maquetteSphere = maquetteBounds.getBoundingSphere(new THREE.Sphere())
          const maquetteMaxDimension = Math.max(maquetteSize.x, maquetteSize.y, maquetteSize.z)
          if (!Number.isFinite(maquetteMaxDimension) || maquetteMaxDimension <= 0) throw new Error('Dimensions de la maquette invalides')
          maquetteFrame = new THREE.Group()
          maquetteFrame.position.copy(maquetteCenter).negate()
          maquetteFrame.add(maquetteModel)
          maquetteFrame.visible = false
          scene.add(maquetteFrame)
          const maquetteDistance = maquetteMaxDimension * 1.5
          maquetteView = {
            position: new THREE.Vector3(maquetteDistance * 0.32, maquetteDistance * 0.33, maquetteDistance * 0.89),
            target: new THREE.Vector3(0, 0, 0),
            near: Math.max(maquetteMaxDimension / 10000, 0.001),
            far: maquetteMaxDimension * 100,
            minDistance: Math.max(maquetteSize.y * 0.35, maquetteSphere.radius * 0.2),
            maxDistance: maquetteDistance * 3.5,
          }
        }

        if (roomFrame) roomFrame.visible = true
        if (maquetteFrame) maquetteFrame.visible = false
        if (roomView) applyCameraView(roomView)
        setStatus('ready')
        onReadyChange(true)
      } catch (error) {
        if (disposed) return
        console.error('Unable to load the 3D models:', error)
        setMessage('Salle ou maquette 3D introuvable ou impossible à charger.')
        setStatus('error')
        onReadyChange(false)
      }
    })()

    return () => {
      disposed = true
      simTokenRef.current += 1
      if (simFrameRef.current !== null) { cancelAnimationFrame(simFrameRef.current); simFrameRef.current = null }
      stopCamera()
      cancelAnimationFrame(frame)
      observer.disconnect()
      if (screenPlane) {
        scene.remove(screenPlane)
        screenPlane.geometry.dispose()
        const material = screenPlane.material
        if (Array.isArray(material)) material.forEach((item) => item.dispose())
        else material.dispose()
      }
      if (imagePlane) {
        scene.remove(imagePlane)
        imagePlane.geometry.dispose()
        const material = imagePlane.material
        if (Array.isArray(material)) material.forEach((item) => item.dispose())
        else material.dispose()
      }
      imageTexture?.dispose()
      videoTexture?.dispose()
      stopCameraRef.current = null
      focusScreenRef.current = null
      resetViewRef.current = null
      controls.dispose()
      paletteMaterials.forEach((material) => material.dispose())
      controlsRef.current = null
      cameraRef.current = null
      simNodesRef.current = {}
      simHomeRef.current = {}
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [mode, onReadyChange])

  // Un nouveau plan (début de session) remet la maquette dans son état
  // initial : home pour le scénario historique, fracture aléatoire sinon.
  useEffect(() => {
    if (mode !== 'simulation') return
    startedExecutionRef.current = null
    simInitialTransformsRef.current = plan?.initial_transforms ?? null
    resetSimulation()
  }, [mode, plan, status, resetSimulation])

  // Rejoue la trajectoire M4 dès que la validation humaine est reçue.
  useEffect(() => {
    if (mode !== 'simulation' || status !== 'ready' || !execution) return
    const key = String(execution.id)
    if (startedExecutionRef.current === key) return
    const nodes = simNodesRef.current
    if (Object.keys(nodes).length === 0) return
    startedExecutionRef.current = key
    simTokenRef.current += 1
    const token = simTokenRef.current
    if (simFrameRef.current !== null) cancelAnimationFrame(simFrameRef.current)
    const steps = execution.steps
    const stepTargets = steps.map((step) => {
      const entries: Array<{ object: THREE.Object3D; endPosition: THREE.Vector3; endQuaternion: THREE.Quaternion; endScale: THREE.Vector3 }> = []
      for (const [name, rows] of Object.entries(step.transforms ?? {})) {
        const object = nodes[name]
        if (!object) continue
        const matrix = matrixFromRows(rows)
        if (!matrix) continue
        const endPosition = new THREE.Vector3()
        const endQuaternion = new THREE.Quaternion()
        const endScale = new THREE.Vector3()
        matrix.decompose(endPosition, endQuaternion, endScale)
        entries.push({ object, endPosition, endQuaternion, endScale })
      }
      return entries
    })
    let stepIndex = 0
    let starts: Array<{
      object: THREE.Object3D
      startPosition: THREE.Vector3
      startQuaternion: THREE.Quaternion
      startScale: THREE.Vector3
      endPosition: THREE.Vector3
      endQuaternion: THREE.Quaternion
      endScale: THREE.Vector3
    }> | null = null
    let stepStartedAt = 0
    const tick = (now: number) => {
      if (token !== simTokenRef.current) return
      if (stepIndex >= stepTargets.length) {
        simFrameRef.current = null
        return
      }
      if (!starts) {
        starts = stepTargets[stepIndex].map((entry) => ({
          ...entry,
          startPosition: entry.object.position.clone(),
          startQuaternion: entry.object.quaternion.clone(),
          startScale: entry.object.scale.clone(),
        }))
        stepStartedAt = now
      }
      const durationMs = Math.max(0, Number(steps[stepIndex]?.duration_s ?? 0) * 1000)
      const progress = durationMs <= 0 ? 1 : Math.min(1, (now - stepStartedAt) / durationMs)
      const eased = easeInOut(progress)
      for (const item of starts) {
        item.object.position.lerpVectors(item.startPosition, item.endPosition, eased)
        item.object.quaternion.slerpQuaternions(item.startQuaternion, item.endQuaternion, eased)
        item.object.scale.lerpVectors(item.startScale, item.endScale, eased)
      }
      if (progress >= 1) {
        for (const item of starts) {
          item.object.position.copy(item.endPosition)
          item.object.quaternion.copy(item.endQuaternion)
          item.object.scale.copy(item.endScale)
        }
        stepIndex += 1
        starts = null
      }
      simFrameRef.current = requestAnimationFrame(tick)
    }
    simFrameRef.current = requestAnimationFrame(tick)
    return () => {
      simTokenRef.current += 1
      if (simFrameRef.current !== null) { cancelAnimationFrame(simFrameRef.current); simFrameRef.current = null }
    }
  }, [mode, status, execution])

  const loadingLabel = mode === 'simulation' ? 'Salle et maquette 3D' : 'Salle opératoire 3D'
  return <div className="viewport-host" ref={hostRef}>
    {status !== 'ready' && <div className={`viewport-message ${status === 'error' ? 'viewport-message-error' : ''}`} role="status">
      <span className="viewport-message-icon">{status === 'loading' ? <LoaderCircle className="spin" size={22} /> : status === 'error' ? <TriangleAlert size={23} /> : <Box size={23} />}</span>
      <strong>{status === 'loading' ? loadingLabel : 'Modèle 3D indisponible'}</strong>
      <span>{message}</span>
      {status === 'error' && <small>Placez le fichier GLB fourni dans public/models pour activer la vue 3D.</small>}
    </div>}
  </div>
})

export default ThreeViewport
