// Rasterises the Annales mark (public/favicon.svg) into the icon set and the social card.
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const mark = await readFile('public/favicon.svg')
const sizes = [
  ['public/apple-touch-icon.png', 180],
  ['public/icon-192.png', 192],
  ['public/icon-512.png', 512],
]
for (const [file, size] of sizes) {
  await sharp(mark, { density: 72 * (size / 32) }).resize(size, size).png().toFile(file)
}

// Maskable icon: the mark's frames inside the 80% safe zone on a full-bleed stage.
const inner = (await readFile('public/favicon.svg', 'utf8')).trim().replace(/<rect width="32" height="32" rx="7" fill="#101211"\/>/, '')
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#101211"/><g transform="translate(4 4)">${inner.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg>`
await sharp(Buffer.from(maskable), { density: 72 * (512 / 40) }).resize(512, 512).png().toFile('public/icon-maskable-512.png')

// Social card, 1200x630. Text is outlined by sharp's SVG renderer with system fonts, so keep it short.
const card = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#101211"/>
  <g transform="translate(96 150) scale(5.2)">${inner.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
  <text x="96" y="420" fill="#f1efe9" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="112">Annales</text>
  <text x="100" y="490" fill="#f1efe9" fill-opacity=".78" font-family="'Segoe UI', Arial, sans-serif" font-size="36">Your year on Netlify, played back from the deploys it kept.</text>
  <rect x="100" y="530" width="140" height="6" fill="#b8231a"/>
</svg>`
await sharp(Buffer.from(card)).png().toFile('public/og.png')

const manifest = {
  name: 'Annales',
  short_name: 'Annales',
  description: 'Netlify kept every version of everything you shipped this year. Annales plays it back.',
  start_url: '/',
  display: 'standalone',
  background_color: '#101211',
  theme_color: '#101211',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
  ],
}
await writeFile('public/site.webmanifest', JSON.stringify(manifest, null, 2) + '\n')
