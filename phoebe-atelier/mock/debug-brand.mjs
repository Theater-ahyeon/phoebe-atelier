import { createRequire } from 'node:module'

const require = createRequire('E:/codex/dsh-web-fork/package.json')
const { chromium } = require('playwright')

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
page.on('console', (m) => console.log('PAGE-CONSOLE:', m.type(), m.text().slice(0, 200)))
page.on('pageerror', (e) => console.log('PAGE-ERROR:', e.message.slice(0, 300)))

await page.goto('http://127.0.0.1:8123/?v3=1')
await page.waitForTimeout(1800)

const info = await page.evaluate(`(() => {
  const brand = document.querySelector("[data-skin-chrome='composer-brand']");
  const out = {
    eb: window.__eb, er: window.__er, bi: window.__bi,
    brand: !!brand,
  };
  if (brand) {
    const r = brand.getBoundingClientRect();
    const cs = getComputedStyle(brand);
    out.rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    out.display = cs.display; out.color = cs.color;
    out.parent = brand.parentElement.tagName + '.' + String(brand.parentElement.className).slice(0, 30);
  } else {
    const phase = document.querySelector('[data-phase]');
    const seat = document.querySelector('[data-composer-seat]');
    out.phaseRoot = !!phase; out.seat = !!seat;
    out.seatParent = seat ? seat.parentElement.tagName : null;
  }
  return out;
})()`)
console.log('DIAG:', JSON.stringify(info, null, 1))

await page.screenshot({ path: 'debug-brand.png', fullPage: false })
await browser.close()
