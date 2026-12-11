// Viewport capture of the top of a page in Chromium or WebKit: node qa/hero.mjs <url> <width> <out> [webkit]
import { chromium, webkit } from '@playwright/test'
const [url, w = '1440', out = 'hero.png', engine = 'chromium'] = process.argv.slice(2)
const width = parseInt(w, 10)
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width, height: width < 800 ? 844 : 900 }, deviceScaleFactor: 1, isMobile: engine !== 'webkit' && width < 800, hasTouch: width < 800 })
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const box = await page.evaluate(() => {
  const f = document.querySelector('.hero-figure, .news-hero-figure')
  const g = f?.parentElement
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } }
  return { figure: r(f), img: r(f?.querySelector('img')), column: r(g), card: r(document.querySelector('.hero-card, .page-hero')) }
})
console.log(engine, width, JSON.stringify(box))
await page.screenshot({ path: out })
await browser.close()
