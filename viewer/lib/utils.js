function safeRequire (path) {
  try {
    return require(path)
  } catch (e) {
    return {}
  }
}
const { loadImage, createCanvas } = safeRequire('canvas')
const THREE = require('three')
const path = require('path')

const textureCache = {}

// node-webgl's EGL context cannot upload node-canvas Image objects through
// texImage2D's DOM-source overload. Convert the decoded image to RGBA bytes
// and use Three.js DataTexture, which uploads through the typed-array path.
async function loadTextureImage (src) {
  const image = await loadImage(src)
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0, image.width, image.height)
  const pixels = context.getImageData(0, 0, image.width, image.height).data
  const texture = new THREE.DataTexture(
    new Uint8Array(pixels),
    image.width,
    image.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  )
  texture.needsUpdate = true
  return texture
}

// todo not ideal, export different functions for browser and node
function loadTexture (texture, cb) {
  if (process.platform === 'browser') {
    return require('./utils.web').loadTexture(texture, cb)
  }

  if (textureCache[texture]) {
    cb(textureCache[texture])
  } else {
    // bundled textures are files under public/; player skins are http(s) URLs
    const isRemote = texture.startsWith('http://') || texture.startsWith('https://')
    const src = isRemote ? texture : path.resolve(__dirname, '../../public/' + texture)
    loadTextureImage(src).then(imageTexture => {
      textureCache[texture] = imageTexture
      cb(imageTexture)
    }).catch(error => {
      console.error('[prismarine-viewer] Failed to load texture ' + texture, error)
    })
  }
}

const pixelCache = {}
// RGBA of a texture, for code that needs the picture itself and not just a map
function loadPixels (texture, cb) {
  if (process.platform === 'browser') {
    return require('./utils.web').loadPixels(texture, cb)
  }

  if (pixelCache[texture]) {
    cb(pixelCache[texture])
  } else {
    loadImage(path.resolve(__dirname, '../../public/' + texture)).then(image => {
      const canvas = createCanvas(image.width, image.height)
      canvas.getContext('2d').drawImage(image, 0, 0)
      pixelCache[texture] = canvas.getContext('2d').getImageData(0, 0, image.width, image.height)
      cb(pixelCache[texture])
    }).catch(error => {
      console.error('[prismarine-viewer] Failed to load texture pixels ' + texture, error)
    })
  }
}

function loadJSON (json, cb) {
  if (process.platform === 'browser') {
    return require('./utils.web').loadJSON(json, cb)
  }
  cb(require(path.resolve(__dirname, '../../public/' + json)))
}

module.exports = { loadTexture, loadPixels, loadJSON }
