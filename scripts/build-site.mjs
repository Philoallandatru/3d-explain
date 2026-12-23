import { cp, copyFile, mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const at = path => join(root, path)
const stage = await mkdtemp(at('.site-build-'))
const inStage = path => join(stage, path)
const output = at('dist')

try {
  await copyFile(at('index.html'), inStage('index.html'))
  await copyFile(at('NOTICE.md'), inStage('NOTICE.md'))
  await mkdir(inStage('ssd-model'))
  const ssdFiles = await readdir(at('ssd-model'))
  const viewerFiles = ssdFiles.filter(entry => entry === 'view.html' || /\.(md|json|csv|png)$/.test(entry))
  for (const entry of viewerFiles) {
    await copyFile(at('ssd-model/' + entry), inStage('ssd-model/' + entry))
  }
  await mkdir(inStage('ssd-model/viewer'))
  await copyFile(at('ssd-model/viewer/THREE-LICENSE.txt'), inStage('ssd-model/viewer/THREE-LICENSE.txt'))
  const pc411 = 'ymtc-pc411-1tb'
  await mkdir(inStage(pc411))
  const pc411Files = [
    'view.html', 'README.md', 'pc411.glb', 'pc411.step', 'pc411.blend', 'parts.csv', 'survey.json',
    'placement.json', 'front.png', 'preview.png', 'macro.png', 'detail.png', 'back.png', 'label.png',
  ]
  await Promise.all(pc411Files.map(entry => copyFile(at(join(pc411, entry)), inStage(join(pc411, entry)))))
  await cp(at('nvme-power-cycle/dist'), inStage('nvme-power-cycle'), { recursive: true })
  await copyFile(at('nvme-power-cycle/preview.png'), inStage('nvme-power-cycle/preview.png'))
  const atxFiles = [
    'atx-ssd/index.html', 'atx-ssd/site.css', 'atx-ssd/site.js', 'atx-ssd/site-bridge.js',
    'atx-ssd/site-embed.css', 'atx-ssd/preview.png', 'atx-ssd/rtx-5090-preview.webp',
    'atx-ssd/smbus/view.html', 'atx-ssd/smbus/README.md',
    ...['view.html', 'README.md', 'evidence.md', 'GPU-SOURCES.md', 'atx-platform.glb', 'rtx-5090-fe.glb',
      'vendor/pc-anatomy/LICENSE.txt', 'vendor/ramulator/LICENSE.txt'].map(file => 'atx-ssd/host-platform/' + file)
  ]
  for (const entry of atxFiles) {
    await mkdir(dirname(inStage(entry)), { recursive: true })
    await copyFile(at(entry), inStage(entry))
  }
  await rm(output, { recursive: true, force: true })
  await rename(stage, output)
  console.log('3D 场景已汇总到 dist/')
} finally {
  await rm(stage, { recursive: true, force: true })
}
