const fs = require('fs')
const os = require('os')
const path = require('path')
const https = require('https')
const tar = require('tar')

const root = path.resolve(__dirname, '..')
const assetUrl = 'https://github.com/DewandaArya/prismarine-viewer/releases/download/viewer-assets/viewer-public.tar.gz'

function hasAssets () {
  return [
    'public/index.js',
    'public/worker.js',
    'public/worldBounds.json'
  ].every(file => fs.existsSync(path.join(root, file))) &&
    fs.existsSync(path.join(root, 'public/textures')) &&
    fs.existsSync(path.join(root, 'public/blocksStates'))
}

function download (url, destination, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Too many redirects while downloading viewer assets'))

    const request = https.get(url, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume()
        return resolve(download(new URL(response.headers.location, url), destination, redirects + 1))
      }

      if (response.statusCode !== 200) {
        response.resume()
        return reject(new Error('Asset download failed with HTTP ' + response.statusCode))
      }

      const output = fs.createWriteStream(destination)
      response.pipe(output)
      output.on('finish', () => output.close(resolve))
      output.on('error', reject)
    })

    request.on('error', reject)
  })
}

async function main () {
  if (process.env.SKIP_PRISMARINE_VIEWER_ASSET_DOWNLOAD === '1') {
    console.log('[prismarine-viewer] Skipping prebuilt asset download (CI build mode)')
    return
  }

  if (hasAssets()) {
    console.log('[prismarine-viewer] Browser assets already exist; skipping download')
    return
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prismarine-viewer-'))
  const archive = path.join(tempDir, 'viewer-public.tar.gz')

  try {
    console.log('[prismarine-viewer] Downloading prebuilt browser assets')
    await download(assetUrl, archive)
    await tar.x({
      file: archive,
      cwd: root,
      filter: entry => entry === 'public' || entry.startsWith('public/')
    })

    if (!hasAssets()) {
      throw new Error('Downloaded archive did not contain the required browser assets')
    }
    console.log('[prismarine-viewer] Browser assets installed successfully')
  } catch (error) {
    console.error('[prismarine-viewer] Unable to install prebuilt browser assets.')
    console.error('[prismarine-viewer] Release URL: ' + assetUrl)
    console.error(error.message)
    process.exitCode = 1
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

main()
