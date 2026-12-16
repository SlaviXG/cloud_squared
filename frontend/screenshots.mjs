// Capture the saved globe in a temporary Chrome profile, without a local server.
import {execFileSync} from 'node:child_process'
import {mkdir, mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const chrome = process.env.CHROME_BIN || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'google-chrome')
const output = resolve('dist', 'screenshots')
const globe = pathToFileURL(resolve('dist', 'cloud2.html'))
await mkdir(output, {recursive: true})
const profile = await mkdtemp(join(tmpdir(), 'cloud2-review-'))
try {
  for (const size of ['1920,1080', '390,844']) {
    for (const [name, query] of [['forward', ''], ['experiment', '?lab'], ['era5', '?era5']]) {
      const file = join(output, name + '-' + size.replace(',', 'x') + '.png')
      execFileSync(chrome, [
        '--headless', '--no-first-run', '--disable-background-networking',
        '--user-data-dir=' + profile, '--window-size=' + size,
        '--virtual-time-budget=3000', '--screenshot=' + file, globe.href + query
      ], {timeout: 30000, stdio: 'inherit'})
    }
  }
  console.log('Review the Chrome screenshots in', output)
} finally {
  await rm(profile, {recursive: true, force: true})
}
