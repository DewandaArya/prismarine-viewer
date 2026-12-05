/* global THREE */

/*
This example uses the core API (.viewer) to render a world and save a screenshot.
It uses @onirenaud/node-webgl so rendering does not require a browser or X server.
*/

global.Worker = require('worker_threads').Worker
const { Schematic } = require('prismarine-schematic')
const fs = require('fs').promises
const path = require('path')
const Vec3 = require('vec3').Vec3

const main = async () => {
  // ESM package resolution ignores NODE_PATH. Resolve via CommonJS first,
  // then dynamically import the absolute entry path from the isolated deps prefix.
  const { createRequire } = require('node:module')
  const localRequire = createRequire(__filename)
  const webgl = await import(localRequire.resolve('@onirenaud/node-webgl'))
  const { createCanvas, installDOM, getDisplayInfo } = webgl
  installDOM()

  global.THREE = require('three')
  const { Viewer, WorldView } = require('../..').viewer

  const viewDistance = 4
  const width = 512
  const height = 512
  const version = '1.16.4'
  const World = require('prismarine-world')(version)
  const Chunk = require('prismarine-chunk')(version)
  const center = new Vec3(30, 90, 30)
  const canvas = createCanvas(width, height)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false })
  const viewer = new Viewer(renderer)

  try {
    const data = await fs.readFile(path.join(__dirname, '../standalone/public/smallhouse1.schem'))
    const schem = await Schematic.read(data, version)
    const world = new World(() => new Chunk())

    await schem.paste(world, new Vec3(0, 60, 0))

    if (!viewer.setVersion(version)) {
      throw new Error('Viewer does not support Minecraft version ' + version)
    }

    const worldView = new WorldView(world, viewDistance, center)
    viewer.listen(worldView)

    viewer.camera.position.set(center.x, center.y, center.z)
    viewer.camera.lookAt(new THREE.Vector3(0, 60, 0))

    await worldView.init(center)
    await viewer.world.waitForChunksToRender()
    renderer.setSize(width, height, false)
    renderer.render(viewer.scene, viewer.camera)

    const image = canvas.toBuffer('image/png')
    if (image.length < 100 || image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
      throw new Error('Viewer did not produce a valid PNG image')
    }

    const outputDir = path.join(__dirname, 'screenshots')
    await fs.mkdir(outputDir, { recursive: true })
    const outputPath = path.join(outputDir, 'test.png')
    await fs.writeFile(outputPath, image)

    console.log('PRISMARINE_VIEWER_RENDER_OK')
    console.log('PNG_BYTES=' + image.length)
    console.log('PNG_PATH=' + outputPath)
    console.log('GRAPHICS_INFO=' + JSON.stringify(getDisplayInfo()))
  } finally {
    // Worker threads keep Node alive after the PNG has been written.
    // Stop them explicitly so CI can finish and upload the screenshot.
    await Promise.all(viewer.world.workers.map(worker => worker.terminate()))
    renderer.dispose()
    canvas.dispose()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
