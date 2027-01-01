import * as THREE from 'three'
import { useEffect, useRef } from 'react'

function createSnowboarder() {
  const rider = new THREE.Group()
  const boardShape = new THREE.Shape()
  boardShape.moveTo(-0.2, -1.02)
  boardShape.quadraticCurveTo(-0.31, -1.3, 0, -1.48)
  boardShape.quadraticCurveTo(0.31, -1.3, 0.2, -1.02)
  boardShape.lineTo(0.15, 0.98)
  boardShape.quadraticCurveTo(0.24, 1.27, 0, 1.48)
  boardShape.quadraticCurveTo(-0.24, 1.27, -0.15, 0.98)
  boardShape.closePath()

  const board = new THREE.Mesh(
    new THREE.ExtrudeGeometry(boardShape, { depth: 0.1, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.06, bevelThickness: 0.04 }),
    new THREE.MeshStandardMaterial({ color: '#242322', metalness: 0.3, roughness: 0.42 }),
  )
  board.position.z = -0.08
  rider.add(board)

  const accent = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.09, 0.035),
    new THREE.MeshStandardMaterial({ color: '#ffba19', emissive: '#6e4a00', roughness: 0.38 }),
  )
  accent.position.set(0, 0.72, 0.09)
  rider.add(accent)

  const darkMaterial = new THREE.MeshStandardMaterial({ color: '#35332f', roughness: 0.68 })
  const jacketMaterial = new THREE.MeshStandardMaterial({ color: '#ffba19', roughness: 0.58 })
  const helmetMaterial = new THREE.MeshStandardMaterial({ color: '#edece7', roughness: 0.42 })
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 8), jacketMaterial)
  torso.position.set(0, 0.05, 0.34)
  rider.add(torso)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), helmetMaterial)
  head.position.set(0, 0.57, 0.36)
  rider.add(head)

  const armGeometry = new THREE.CapsuleGeometry(0.075, 0.42, 3, 6)
  const leftArm = new THREE.Mesh(armGeometry, darkMaterial)
  leftArm.position.set(-0.3, 0.12, 0.3)
  leftArm.rotation.z = -1.05
  rider.add(leftArm)
  const rightArm = new THREE.Mesh(armGeometry, darkMaterial)
  rightArm.position.set(0.3, 0.12, 0.3)
  rightArm.rotation.z = 1.05
  rider.add(rightArm)

  for (const x of [-0.12, 0.12]) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.32, 0.16), darkMaterial)
    boot.position.set(x, -0.43, 0.18)
    rider.add(boot)
  }

  for (const y of [-0.48, 0.45]) {
    const binding = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.13, 0.08),
      new THREE.MeshStandardMaterial({ color: '#a77b1c', roughness: 0.5 }),
    )
    binding.position.set(0, y, 0.08)
    rider.add(binding)
  }
  return rider
}

export default function LandingSnowboard() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
    if (!context) return

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100)
    camera.position.set(0, 0, 24)

    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15

    scene.add(new THREE.AmbientLight('#e5e3dd', 2.1))
    const keyLight = new THREE.DirectionalLight('#fff0c4', 2.4)
    keyLight.position.set(-3, 7, 10)
    scene.add(keyLight)

    const routeMaterial = new THREE.LineBasicMaterial({ color: '#edece7', transparent: true, opacity: 0.2 })
    const trailMaterial = new THREE.LineBasicMaterial({ color: '#ffba19', transparent: true, opacity: 0.56 })
    let routeGeometry = new THREE.BufferGeometry()
    let trailGeometry = new THREE.BufferGeometry()
    const routeLine = new THREE.Line(routeGeometry, routeMaterial)
    const trailLine = new THREE.Line(trailGeometry, trailMaterial)
    routeLine.position.z = -0.8
    trailLine.position.z = -0.65
    scene.add(routeLine, trailLine)

    const rider = createSnowboarder()
    scene.add(rider)

    const flakeCount = 110
    const flakePositions = new Float32Array(flakeCount * 3)
    for (let index = 0; index < flakeCount; index += 1) {
      flakePositions[index * 3] = (Math.random() - 0.5) * 24
      flakePositions[index * 3 + 1] = (Math.random() - 0.5) * 22
      flakePositions[index * 3 + 2] = 0.8 + Math.random() * 1.2
    }
    const flakeGeometry = new THREE.BufferGeometry()
    flakeGeometry.setAttribute('position', new THREE.BufferAttribute(flakePositions, 3))
    const flakes = new THREE.Points(
      flakeGeometry,
      new THREE.PointsMaterial({ color: '#edece7', size: 0.045, transparent: true, opacity: 0.42, sizeAttenuation: true }),
    )
    scene.add(flakes)

    const routeHeight = 19
    const routePointCount = 320
    let route: THREE.CatmullRomCurve3
    let scrollProgress = 0
    let animationFrame = 0
    let previousTime = 0
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const updateRoute = () => {
      const aspect = window.innerWidth / Math.max(window.innerHeight, 1)
      const halfWidth = Math.min(routeHeight * aspect * 0.39, 7.5)
      route = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-halfWidth * 0.16, routeHeight / 2, 0),
        new THREE.Vector3(halfWidth * 0.52, routeHeight * 0.32, 0),
        new THREE.Vector3(-halfWidth * 0.54, routeHeight * 0.08, 0),
        new THREE.Vector3(halfWidth * 0.48, -routeHeight * 0.16, 0),
        new THREE.Vector3(-halfWidth * 0.46, -routeHeight * 0.39, 0),
        new THREE.Vector3(halfWidth * 0.12, -routeHeight / 2, 0),
      ])
      const points = route.getPoints(routePointCount)
      routeGeometry.dispose()
      trailGeometry.dispose()
      routeGeometry = new THREE.BufferGeometry().setFromPoints(points)
      trailGeometry = new THREE.BufferGeometry().setFromPoints(points)
      routeLine.geometry = routeGeometry
      trailLine.geometry = trailGeometry
      camera.left = -routeHeight * aspect / 2
      camera.right = routeHeight * aspect / 2
      camera.top = routeHeight / 2
      camera.bottom = -routeHeight / 2
      camera.updateProjectionMatrix()
      renderer.setSize(window.innerWidth, window.innerHeight, false)
      flakeGeometry.attributes.position.needsUpdate = true
    }

    const updateScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      scrollProgress = maxScroll > 0 ? THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1) : 0
      trailGeometry.setDrawRange(0, Math.floor(scrollProgress * routePointCount) + 1)
      const point = route.getPointAt(scrollProgress)
      const tangent = route.getTangentAt(scrollProgress)
      rider.position.set(point.x, point.y, 0)
      rider.rotation.z = Math.atan2(tangent.x, tangent.y) + Math.sin(scrollProgress * Math.PI * 12) * 0.1
      rider.rotation.x = Math.sin(scrollProgress * Math.PI * 10) * 0.08
      rider.scale.setScalar(THREE.MathUtils.lerp(0.75, 1.12, Math.sin(scrollProgress * Math.PI) * 0.5 + 0.5))
    }

    const resize = () => {
      updateRoute()
      updateScroll()
      renderer.render(scene, camera)
    }

    const render = (time: number) => {
      const delta = Math.min((time - previousTime) / 1000, 0.05)
      previousTime = time
      const positions = flakeGeometry.attributes.position.array as Float32Array
      for (let index = 0; index < flakeCount; index += 1) {
        const offset = index * 3
        positions[offset + 1] -= delta * (0.4 + (index % 5) * 0.12)
        positions[offset] += Math.sin(time / 1800 + index) * delta * 0.08
        if (positions[offset + 1] < -routeHeight / 2) {
          positions[offset + 1] = routeHeight / 2
          positions[offset] = (Math.random() - 0.5) * routeHeight * (window.innerWidth / window.innerHeight)
        }
      }
      flakeGeometry.attributes.position.needsUpdate = true
      renderer.render(scene, camera)
      if (!reducedMotion) animationFrame = window.requestAnimationFrame(render)
    }

    updateRoute()
    updateScroll()
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', updateScroll, { passive: true })
    renderer.render(scene, camera)
    if (!reducedMotion) animationFrame = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', updateScroll)
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points)) return
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach((material) => material.dispose())
      })
      renderer.dispose()
    }
  }, [])

  return <canvas className="landing-snowboard-canvas" ref={canvasRef} aria-hidden="true" />
}
