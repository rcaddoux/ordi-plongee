// Génère public/comparatif-ordinateurs.pdf à partir de docs/comparatif-ordinateurs.html, avec Chrome
// sans interface (aucune dépendance npm). Chrome : variable CHROME, sinon emplacements usuels.
//   npm run comparatif
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'docs', 'comparatif-ordinateurs.html')
const out = join(root, 'public', 'comparatif-ordinateurs.pdf')

const candidates = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean)
const chrome = candidates.find((p) => existsSync(p))
if (!chrome) {
  console.error('Chrome introuvable : indiquez son chemin dans la variable CHROME.')
  process.exit(1)
}

execFileSync(chrome, [
  '--headless',
  '--disable-gpu',
  '--no-pdf-header-footer',
  `--print-to-pdf=${out}`,
  pathToFileURL(src).href,
], { stdio: ['ignore', 'ignore', 'inherit'] })
console.log(`PDF généré : ${out}`)
