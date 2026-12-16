// Package the globe and its saved runs for an offline browser review.
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {build} from 'vite'

const bundle = await build({
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: Infinity,
    rollupOptions: {output: {inlineDynamicImports: true}}
  }
})
const asset = suffix => bundle.output.find(item => item.fileName.endsWith(suffix))
const dataUrl = async (file, type) =>
  'data:' + type + ';base64,' + (await readFile('public/' + file)).toString('base64')

const script = asset('.js').code
  .replaceAll('/countries.geojson', await dataUrl('countries.geojson', 'application/json'))
  .replaceAll('/land.geojson', await dataUrl('land.geojson', 'application/json'))
  .replaceAll('/borders.geojson', await dataUrl('borders.geojson', 'application/json'))
  .replaceAll('/relief.jpg', await dataUrl('relief.jpg', 'image/jpeg'))
  .replaceAll(/<\/script/gi, '<\\/script')
const html = asset('.html').source
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + asset('.css').source + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module">' + script + '</script>')

await mkdir('dist', {recursive: true})
await writeFile('dist/cloud2.html', html)
console.log('Open frontend/dist/cloud2.html for offline playback.')
