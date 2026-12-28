import { useEffect, useRef } from 'react'
import type * as Three from 'three'

function createScaleTexture(THREE: typeof import('three')) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 768
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create the koi scale texture')

  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  for (let row = 0; row < 30; row += 1) {
    const offset = row % 2 ? 24 : 0
    for (let column = -1; column < 49; column += 1) {
      const x = column * 32 + offset
      const y = row * 26
      context.beginPath()
      context.arc(x, y, 18, Math.PI * .12, Math.PI * .88)
      context.strokeStyle = 'rgba(107, 120, 97, 0.14)'
      context.lineWidth = 1
      context.stroke()
      context.beginPath()
      context.arc(x, y + 1, 13, Math.PI * .18, Math.PI * .5)
      context.strokeStyle = 'rgba(255, 255, 255, 0.62)'
      context.lineWidth = 1.2
      context.stroke()
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function createBodyGeometry(THREE: typeof import('three')) {
  const lengthSegments = 192
  const radialSegments = 64
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const baseColor = new THREE.Color('#f2eedc')
  const patchColor = new THREE.Color('#c65c35')
  const patches = [
    { x: -.73, y: .36, rx: .23, ry: .55 },
    { x: -.19, y: -.2, rx: .2, ry: .56 },
    { x: .48, y: .28, rx: .2, ry: .53 },
    { x: .98, y: -.08, rx: .13, ry: .62 },
  ]

  for (let xIndex = 0; xIndex <= lengthSegments; xIndex += 1) {
    const u = xIndex / lengthSegments
    const x = (u - .5) * 3.2
    const taper = Math.pow(Math.max(0, Math.sin(Math.PI * u)), .72)
    const verticalRadius = .035 + taper * .47 * (.84 + .3 * u)
    const depthRadius = verticalRadius * .64

    for (let ringIndex = 0; ringIndex <= radialSegments; ringIndex += 1) {
      const v = ringIndex / radialSegments
      const angle = v * Math.PI * 2
      const vertical = Math.cos(angle)
      const y = verticalRadius * vertical
      const z = depthRadius * Math.sin(angle)
      positions.push(x, y, z)
      uvs.push(u, 1 - v)

      let spot = 0
      for (const patch of patches) {
        const dx = (x - patch.x) / patch.rx
        const dy = (vertical - patch.y) / patch.ry
        const distance = Math.sqrt(dx * dx + dy * dy)
        const edge = 1 + .08 * Math.sin(angle * 9 + x * 21) + .04 * Math.sin(angle * 17 - x * 13)
        spot = Math.max(spot, THREE.MathUtils.smoothstep(edge - distance, 0, .28))
      }

      const color = baseColor.clone().lerp(patchColor, spot)
      const scaleShade = 1 + Math.sin(x * 88 + angle * 29) * .012
      colors.push(color.r * scaleShade, color.g * scaleShade, color.b * scaleShade)
    }
  }

  for (let xIndex = 0; xIndex < lengthSegments; xIndex += 1) {
    for (let ringIndex = 0; ringIndex < radialSegments; ringIndex += 1) {
      const current = xIndex * (radialSegments + 1) + ringIndex
      const next = current + radialSegments + 1
      indices.push(current, next, current + 1, next, next + 1, current + 1)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function addFinRibs(
  THREE: typeof import('three'),
  parent: Three.Group,
  points: Array<[number, number]>,
  material: Three.LineBasicMaterial,
) {
  const origin = new THREE.Vector3(0, 0, .018)
  for (const [x, y] of points) {
    const curve = new THREE.QuadraticBezierCurve3(
      origin,
      new THREE.Vector3(x * .45, y * .2, .03),
      new THREE.Vector3(x, y, .012),
    )
    const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(12))
    parent.add(new THREE.Line(geometry, material))
  }
}

function createFish(THREE: typeof import('three'), scaleTexture: Three.CanvasTexture) {
  const fish = new THREE.Group()
  const bodyGeometry = createBodyGeometry(THREE)
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: scaleTexture,
    vertexColors: true,
    roughness: .34,
    metalness: .015,
    clearcoat: .9,
    clearcoatRoughness: .18,
  })
  fish.add(new THREE.Mesh(bodyGeometry, bodyMaterial))

  const finMaterial = new THREE.MeshPhysicalMaterial({
    color: '#eee8d8',
    roughness: .4,
    clearcoat: .45,
    clearcoatRoughness: .25,
    side: THREE.DoubleSide,
  })
  const finRibMaterial = new THREE.LineBasicMaterial({ color: '#c4bca7', transparent: true, opacity: .7 })

  const tail = new THREE.Group()
  tail.position.x = -1.46
  const tailShape = new THREE.Shape()
  tailShape.moveTo(0, 0)
  tailShape.bezierCurveTo(-.27, .12, -.64, .65, -1.05, .82)
  tailShape.bezierCurveTo(-.86, .43, -.73, .15, -.56, 0)
  tailShape.bezierCurveTo(-.73, -.15, -.86, -.43, -1.05, -.82)
  tailShape.bezierCurveTo(-.64, -.65, -.27, -.12, 0, 0)
  tail.add(new THREE.Mesh(new THREE.ShapeGeometry(tailShape, 32), finMaterial))
  addFinRibs(THREE, tail, [[-.98, .73], [-.82, .5], [-.66, .3], [-.56, .12], [-.98, -.73], [-.82, -.5], [-.66, -.3], [-.56, -.12]], finRibMaterial)
  fish.add(tail)

  const dorsalShape = new THREE.Shape()
  dorsalShape.moveTo(-.56, .34)
  dorsalShape.quadraticCurveTo(-.32, .62, -.18, .57)
  dorsalShape.quadraticCurveTo(-.04, .72, .12, .53)
  dorsalShape.quadraticCurveTo(.28, .63, .48, .35)
  dorsalShape.quadraticCurveTo(.02, .44, -.56, .34)
  const dorsal = new THREE.Mesh(new THREE.ShapeGeometry(dorsalShape, 24), finMaterial)
  dorsal.position.z = .015
  fish.add(dorsal)

  const pectoralFins: Three.Group[] = []
  for (const side of [-1, 1]) {
    const finGroup = new THREE.Group()
    finGroup.position.set(.28, -.02, side * .22)
    const finShape = new THREE.Shape()
    finShape.moveTo(0, 0)
    finShape.quadraticCurveTo(-.34, -.08, -.5, -.48)
    finShape.quadraticCurveTo(-.14, -.39, .17, -.08)
    finShape.quadraticCurveTo(.1, -.02, 0, 0)
    const fin = new THREE.Mesh(new THREE.ShapeGeometry(finShape, 18), finMaterial)
    finGroup.add(fin)
    addFinRibs(THREE, finGroup, [[-.4, -.4], [-.28, -.3], [-.16, -.2]], finRibMaterial)
    fish.add(finGroup)
    pectoralFins.push(finGroup)
  }

  const eyeWhiteMaterial = new THREE.MeshPhysicalMaterial({ color: '#f5efdf', roughness: .22, clearcoat: .8 })
  const irisMaterial = new THREE.MeshPhysicalMaterial({ color: '#8a4c32', roughness: .28 })
  const pupilMaterial = new THREE.MeshPhysicalMaterial({ color: '#17221b', roughness: .12, clearcoat: 1 })
  const eyeGeometry = new THREE.SphereGeometry(1, 32, 24)
  for (const side of [-1, 1]) {
    const eye = new THREE.Group()
    eye.position.set(1.28, .115, side * .16)
    const white = new THREE.Mesh(eyeGeometry, eyeWhiteMaterial)
    white.scale.set(.075, .075, .06)
    eye.add(white)
    const iris = new THREE.Mesh(eyeGeometry, irisMaterial)
    iris.scale.set(.047, .047, .025)
    iris.position.z = side * .047
    eye.add(iris)
    const pupil = new THREE.Mesh(eyeGeometry, pupilMaterial)
    pupil.scale.set(.025, .029, .016)
    pupil.position.set(.009, .004, side * .064)
    eye.add(pupil)
    const glintMaterial = new THREE.MeshBasicMaterial({ color: '#fff8df' })
    const glint = new THREE.Mesh(new THREE.SphereGeometry(.009, 12, 8), glintMaterial)
    glint.position.set(.018, .019, side * .08)
    eye.add(glint)
    fish.add(eye)
  }

  const gillMaterial = new THREE.MeshPhysicalMaterial({ color: '#b76a48', roughness: .45 })
  for (const side of [-1, 1]) {
    const points = [
      new THREE.Vector3(1.02, .18, side * .145),
      new THREE.Vector3(1.08, .03, side * .18),
      new THREE.Vector3(1.03, -.14, side * .15),
    ]
    const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, .012, 6, false)
    fish.add(new THREE.Mesh(geometry, gillMaterial))
  }

  fish.scale.setScalar(1.08)
  return { fish, tail, pectoralFins }
}

export default function KoiFish3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let disposed = false
    let frameId = 0
    let isVisible = false
    let cleanup = () => {}

    const initialize = async () => {
      let renderer: Three.WebGLRenderer | null = null
      try {
        const THREE = await import('three')
        if (disposed) return

        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.1

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(38, 2, .1, 30)
        camera.position.set(0, 0, 4.15)
        scene.add(new THREE.HemisphereLight(0xfff7e9, 0x42634d, 2.1))

        const keyLight = new THREE.DirectionalLight(0xfff0d7, 3)
        keyLight.position.set(1.5, 3, 5)
        scene.add(keyLight)

        const rimLight = new THREE.DirectionalLight(0x9fe0b0, 2.1)
        rimLight.position.set(-3, 1, -2)
        scene.add(rimLight)

        const fillLight = new THREE.PointLight(0xffa66f, .55, 9)
        fillLight.position.set(2, -.8, 3)
        scene.add(fillLight)

        const scaleTexture = createScaleTexture(THREE)
        const { fish, tail, pectoralFins } = createFish(THREE, scaleTexture)
        scene.add(fish)
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const resizeObserver = new ResizeObserver(() => {
          const bounds = canvas.getBoundingClientRect()
          if (!bounds.width || !bounds.height) return
          renderer?.setSize(bounds.width, bounds.height, false)
          camera.aspect = bounds.width / bounds.height
          camera.updateProjectionMatrix()
        })
        resizeObserver.observe(canvas)

        const render = (now: number) => {
          frameId = 0
          if (disposed || !isVisible) return
          const time = now / 1000
          fish.position.set(Math.sin(time * .62) * .24, Math.sin(time * 1.15) * .045, 0)
          fish.rotation.set(
            Math.sin(time * .48) * .035,
            Math.sin(time * .42) * .11,
            Math.sin(time * .68) * .025,
          )
          tail.rotation.z = Math.sin(time * 5.2) * .24
          pectoralFins.forEach((fin, index) => {
            fin.rotation.z = Math.sin(time * 3.2 + index * Math.PI) * .09
          })
          renderer?.render(scene, camera)
          canvas.classList.add('is-ready')
          if (!reducedMotion) frameId = requestAnimationFrame(render)
        }

        const visibilityObserver = new IntersectionObserver(([entry]) => {
          isVisible = entry.isIntersecting
          if (isVisible && frameId === 0) frameId = requestAnimationFrame(render)
          if (!isVisible && frameId !== 0) {
            cancelAnimationFrame(frameId)
            frameId = 0
          }
        }, { threshold: 0 })
        visibilityObserver.observe(canvas)

        cleanup = () => {
          visibilityObserver.disconnect()
          resizeObserver.disconnect()
          cancelAnimationFrame(frameId)
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
              object.geometry.dispose()
              const materials = Array.isArray(object.material) ? object.material : [object.material]
              materials.forEach((material) => material.dispose())
            }
          })
          scaleTexture.dispose()
          renderer?.dispose()
        }
      } catch (error) {
        renderer?.dispose()
        if (!disposed) console.error('Unable to render the 3D koi; the illustrated fallback remains visible.', error)
      }
    }

    void initialize()
    return () => {
      disposed = true
      cleanup()
    }
  }, [])

  return <canvas className="landing-koi-canvas" ref={canvasRef} aria-hidden="true" />
}
