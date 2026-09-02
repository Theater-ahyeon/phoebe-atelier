/**
 * Character recut pipeline: rebuild main-left / main-right / main-vision
 * from the pristine AI originals in assets/original/, then add a black
 * separation outline. Replaces the previous cutouts whose halo glow was
 * clipped by hard flood boundaries (and whose vision form had a hole).
 *
 * Recipe (mirrors assets/PROMPTS.md and TUTORIAL section 4):
 *   1. Edge flood fill: background = pixels reachable from the canvas
 *      border with local continuity < LOCAL_MAX, total distance from the
 *      background reference < TOTAL_MAX, and the neutral-phase guard
 *      (b - r < BLUE_PHASE_MAX and saturation < SAT_MAX). The interior
 *      keeps 100% of the original pixels.
 *   2. Glow falloff rebuild: color distance from the background mapped to
 *      alpha, unioned with the person mask — the halo decays smoothly
 *      instead of stopping at a flood boundary.
 *   3. Two feather passes: blur-then-max alpha, then re-solidify the
 *      interior (a fully-surrounded opaque pixel stays 255).
 *   4. Edge decontamination: boundary-band pixels still close to the
 *      background color fade out by distance.
 *   5. Crop to content, scale to the legacy canvas height so the CSS
 *      layout keeps its previous footprint, and write assets/src/main-*.png.
 *
 * The black separation outline is opt-in (pass --outline); the default
 * renders clean artwork without a stroke.
 *
 * Run: node scripts/cutout-characters.mjs [--outline] [--check]
 *   --check only renders the self-check sheets (red / navy / checker).
 */
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const originalDir = join(root, 'assets', 'original')
const sourceDir = join(root, 'assets', 'src')
const checkDir = join(root, 'assets', 'cutout-check')
const checkOnly = process.argv.includes('--check')
const withOutline = process.argv.includes('--outline')

const LOCAL_MAX = 9 // per-step flood continuity
const TOTAL_MAX = 100 // L1 distance from the background reference
const BLUE_PHASE_MAX = 12 // b - r guard: background is neutral grey
const SAT_MAX = 0.08 // saturation guard (max-min)/max
const GLOW_LOW = 14 // distance where the glow falloff starts
const GLOW_HIGH = 118 // distance where the glow reaches full alpha
const OUTLINE_RGB = [12, 16, 30] // near-black navy
const OUTLINE_WIDTH = 3 // px at source scale
const CRISP_MIN = 170 // alpha jump that counts as a real silhouette edge
const MIN_OUTLINE_SEED = 800 // crisp-edge components below this are art sparkles

/** Targets keep the rendered footprint identical to the previous cutouts. */
const TARGETS = [
  { source: 'image-6a9948cf9e4a1ac508121d6f4257d7f2.png', output: 'main-left.png', legacyHeight: 1138, outlineMode: 'contour' },
  { source: 'image-6bb36ef2c20ec24bc9797ac9b3efbeef.png', output: 'main-right.png', legacyHeight: 1173, outlineMode: 'crisp', haloCap: true },
  { source: 'image-e99c5ec0c786850a0b1e36dab6c61ca5.png', output: 'main-vision.png', legacyHeight: 1195, outlineMode: 'crisp' },
  { source: 'image-96cfce7245921402c4187213eb06a4ab.png', output: 'chibi.png', legacyHeight: 734, outlineMode: 'contour' },
]

async function loadRaw(file) {
  const { data, info } = await sharp(join(originalDir, file))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}

/** Edge flood fill from the four canvas borders. */
function floodBackground(data, width, height) {
  const reference = [0, 0, 0]
  let refCount = 0
  const sample = (x, y) => {
    const i = (y * width + x) * 4
    reference[0] += data[i]; reference[1] += data[i + 1]; reference[2] += data[i + 2]
    refCount += 1
  }
  for (let x = 0; x < width; x += 7) { sample(x, 0); sample(x, height - 1) }
  for (let y = 0; y < height; y += 7) { sample(0, y); sample(width - 1, y) }
  reference[0] /= refCount; reference[1] /= refCount; reference[2] /= refCount

  const totalDist = (i) => (
    Math.abs(data[i] - reference[0])
    + Math.abs(data[i + 1] - reference[1])
    + Math.abs(data[i + 2] - reference[2])
  )
  const neutral = (i) => {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const max = Math.max(r, g, b)
    if (max === 0) return true
    const sat = (max - Math.min(r, g, b)) / max
    return (b - r) < BLUE_PHASE_MAX && sat < SAT_MAX
  }

  const mask = new Uint8Array(width * height) // 1 = background
  const queue = new Int32Array(width * height)
  let head = 0, tail = 0
  const push = (x, y) => {
    const p = y * width + x
    if (mask[p]) return
    const i = p * 4
    if (totalDist(i) >= TOTAL_MAX || !neutral(i)) return
    mask[p] = 1
    queue[tail++] = p
  }
  for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1) }
  for (let y = 0; y < height; y++) { push(0, y); push(width - 1, y) }
  while (head < tail) {
    const p = queue[head++]
    const x = p % width, y = (p / width) | 0
    const pi = p * 4
    const tryMove = (nx, ny) => {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) return
      const np = ny * width + nx
      if (mask[np]) return
      const ni = np * 4
      const local = Math.abs(data[ni] - data[pi])
        + Math.abs(data[ni + 1] - data[pi + 1])
        + Math.abs(data[ni + 2] - data[pi + 2])
      if (local >= LOCAL_MAX) return
      if (totalDist(ni) >= TOTAL_MAX || !neutral(ni)) return
      mask[np] = 1
      queue[tail++] = np
    }
    tryMove(x + 1, y); tryMove(x - 1, y); tryMove(x, y + 1); tryMove(x, y - 1)
  }
  return { mask, reference }
}

function boxBlurAlpha(alpha, width, height, radius) {
  const out = new Float32Array(width * height)
  const tmp = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    let sum = 0
    for (let x = -radius; x <= radius; x++) sum += alpha[y * width + Math.min(width - 1, Math.max(0, x))]
    for (let x = 0; x < width; x++) {
      tmp[y * width + x] = sum / (radius * 2 + 1)
      sum -= alpha[y * width + Math.min(width - 1, Math.max(0, x - radius))]
      sum += alpha[y * width + Math.min(width - 1, Math.max(0, x + radius + 1))]
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0
    for (let y = -radius; y <= radius; y++) sum += tmp[Math.min(height - 1, Math.max(0, y)) * width + x]
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / (radius * 2 + 1)
      sum -= tmp[Math.min(height - 1, Math.max(0, y - radius)) * width + x]
      sum += tmp[Math.min(height - 1, Math.max(0, y + radius + 1)) * width + x]
    }
  }
  return out
}

/**
 * Build the final alpha: person mask from the flood, unioned with the
 * luminance-distance glow falloff, then feathered with two blur-max
 * passes that keep the interior solid.
 */
function buildAlpha(data, width, height, backgroundMask, reference) {
  const alpha = new Float32Array(width * height)
  for (let p = 0; p < width * height; p++) {
    const i = p * 4
    const colorDist = Math.abs(data[i] - reference[0])
      + Math.abs(data[i + 1] - reference[1])
      + Math.abs(data[i + 2] - reference[2])
    const glow = Math.min(1, Math.max(0, (colorDist - GLOW_LOW) / (GLOW_HIGH - GLOW_LOW)))
    const person = backgroundMask[p] ? 0 : 1
    alpha[p] = Math.max(person, glow) * 255
  }
  for (let pass = 0; pass < 3; pass++) {
    const blurred = boxBlurAlpha(alpha, width, height, pass === 2 ? 6 : 3)
    for (let p = 0; p < width * height; p++) alpha[p] = Math.max(alpha[p], blurred[p] * 0.86)
  }
  // Re-solidify the interior: any pixel whose 5px-dilated neighbourhood is
  // fully non-background belongs to the figure, not to the falloff.
  const solid = new Uint8Array(width * height)
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const p = y * width + x
      let allPerson = true
      for (let dy = -2; dy <= 2 && allPerson; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (backgroundMask[p + dy * width + dx]) { allPerson = false; break }
        }
      }
      if (allPerson) solid[p] = 1
    }
  }
  for (let p = 0; p < width * height; p++) if (solid[p]) alpha[p] = 255
  // Edge decontamination: boundary pixels still close to the grey fade out.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      if (alpha[p] === 0) continue
      const i = p * 4
      const transparentNeighbour = (x > 0 && alpha[p - 1] < 10) || (x < width - 1 && alpha[p + 1] < 10)
        || (y > 0 && alpha[p - width] < 10) || (y < height - 1 && alpha[p + width] < 10)
      if (!transparentNeighbour) continue
      const colorDist = Math.abs(data[i] - reference[0])
        + Math.abs(data[i + 1] - reference[1])
        + Math.abs(data[i + 2] - reference[2])
      if (colorDist < 36) alpha[p] *= colorDist / 36
    }
  }
  return alpha
}

/**
 * Halo-disk cap: the artwork's round glow reads as a solid porcelain plate on
 * dark scenes because its interior is fully opaque. Detect the bright disk
 * (centroid + radius of near-white opaque pixels above mid height) and fade
 * its alpha radially so the disk turns into a real aura.
 */
function applyHaloCap(alpha, data, width, height) {
  let sx = 0, sy = 0, sn = 0, rMax2 = 0
  for (let y = 0; y < Math.floor(height * 0.55); y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      if (alpha[p] < 240) continue
      const i = p * 4
      const lum = (data[i] + data[i + 1] + data[i + 2]) / 3
      if (lum < 215) continue
      sx += x; sy += y; sn += 1
    }
  }
  if (sn < 500) return
  const cx = sx / sn, cy = sy / sn
  for (let y = 0; y < Math.floor(height * 0.55); y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      if (alpha[p] < 240) continue
      const i = p * 4
      const lum = (data[i] + data[i + 1] + data[i + 2]) / 3
      if (lum < 215) continue
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy)
      if (d2 > rMax2) rMax2 = d2
    }
  }
  const rMax = Math.sqrt(rMax2)
  const rInner = rMax * 0.45
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy))
      if (d <= rInner || d > rMax) continue
      const cap = 255 - Math.round(((d - rInner) / (rMax - rInner)) * 135)
      if (alpha[p] > cap) alpha[p] = cap
    }
  }
}

/**
 * Crisp silhouette boundary in the final alpha, dilated outward.
 *
 * mode 'crisp': seed at sharp alpha steps (real silhouette edges — the
 * glow's soft ramp never qualifies), then drop small seed components so
 * in-art sparkles and burst rays are not individually outlined.
 * mode 'contour': trace the boundary of the largest alpha>=200 component
 * (the body) — for artwork whose light rays are crisp edges themselves.
 */
function buildOutline(alpha, width, height, mode) {
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : alpha[y * width + x])
  let seed = new Uint8Array(width * height)
  if (mode === 'contour') {
    // Largest connected component of the near-opaque mask.
    const solid = new Uint8Array(width * height)
    for (let p = 0; p < width * height; p++) solid[p] = alpha[p] >= 200 ? 1 : 0
    const label = new Int32Array(width * height).fill(-1)
    let best = -1, bestSize = 0, nextLabel = 0
    const queue = new Int32Array(width * height)
    for (let start = 0; start < width * height; start++) {
      if (!solid[start] || label[start] !== -1) continue
      let head = 0, tail = 0, size = 0
      label[start] = nextLabel
      queue[tail++] = start
      while (head < tail) {
        const p = queue[head++]
        size += 1
        const x = p % width, y = (p / width) | 0
        const visit = (np) => {
          if (np < 0 || np >= width * height || !solid[np] || label[np] !== -1) return
          if ((np === p - 1 && x === 0) || (np === p + 1 && x === width - 1)) return
          label[np] = nextLabel
          queue[tail++] = np
        }
        visit(p - 1); visit(p + 1); visit(p - width); visit(p + width)
      }
      if (size > bestSize) { bestSize = size; best = nextLabel }
      nextLabel += 1
    }
    for (let p = 0; p < width * height; p++) {
      if (label[p] !== best) continue
      const x = p % width, y = (p / width) | 0
      if (at(x - 1, y) < 200 || at(x + 1, y) < 200 || at(x, y - 1) < 200 || at(x, y + 1) < 200) seed[p] = 1
    }
  } else {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x
        const a = alpha[p]
        if (a < 200) continue
        const minNeighbour = Math.min(at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1))
        if (a - minNeighbour < CRISP_MIN) continue
        seed[p] = 1
      }
    }
    // Drop small seed components: sparkle/ray outlines are noise.
    const comp = new Int32Array(width * height).fill(-1)
    const queue = new Int32Array(width * height)
    const sizes = [0]
    for (let start = 0; start < width * height; start++) {
      if (!seed[start] || comp[start] !== -1) continue
      const id = sizes.length
      let head = 0, tail = 0, size = 0
      comp[start] = id
      queue[tail++] = start
      while (head < tail) {
        const p = queue[head++]
        size += 1
        const x = p % width, y = (p / width) | 0
        const visit = (np) => {
          if (np < 0 || np >= width * height || !seed[np] || comp[np] !== -1) return
          if ((np === p - 1 && x === 0) || (np === p + 1 && x === width - 1)) return
          comp[np] = id
          queue[tail++] = np
        }
        visit(p - 1); visit(p + 1); visit(p - width); visit(p + width)
      }
      sizes.push(size)
    }
    for (let p = 0; p < width * height; p++) {
      if (seed[p] && sizes[comp[p]] < MIN_OUTLINE_SEED) seed[p] = 0
    }
  }
  // Dilate the seed outward by OUTLINE_WIDTH (Chebyshev passes).
  let current = seed
  for (let step = 0; step < OUTLINE_WIDTH; step++) {
    const next = new Uint8Array(current)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x
        if (current[p]) continue
        if ((x > 0 && current[p - 1]) || (x < width - 1 && current[p + 1])
          || (y > 0 && current[p - width]) || (y < height - 1 && current[p + width])) next[p] = 1
      }
    }
    current = next
  }
  // The stroke only lives outside the figure body (alpha < 200).
  for (let p = 0; p < width * height; p++) {
    if (current[p] && alpha[p] >= 200) current[p] = 0
  }
  return current
}

async function processTarget(target) {
  const { data, width, height } = await loadRaw(target.source)
  const { mask: backgroundMask, reference } = floodBackground(data, width, height)
  const alpha = buildAlpha(data, width, height, backgroundMask, reference)
  if (target.haloCap) applyHaloCap(alpha, data, width, height)
  const outline = withOutline
    ? buildOutline(alpha, width, height, target.outlineMode ?? 'crisp')
    : null

  // Content bbox (visible artwork incl. outline), trimmed to the legacy
  // canvas height so the CSS footprint stays identical.
  let minX = width, minY = height, maxX = 0, maxY = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      if (alpha[p] > 8 || outline?.[p]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const margin = 4
  minX = Math.max(0, minX - margin); minY = Math.max(0, minY - margin)
  maxX = Math.min(width - 1, maxX + margin); maxY = Math.min(height - 1, maxY + margin)
  const cropW = maxX - minX + 1, cropH = maxY - minY + 1

  const out = Buffer.alloc(cropW * cropH * 4)
  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const sx = minX + x, sy = minY + y
      const p = sy * width + sx
      const i = p * 4
      const o = (y * cropW + x) * 4
      if (outline?.[p]) {
        let a = alpha[p]
        if (a < 140) a = 140 + (a * 0.4)
        out[o] = OUTLINE_RGB[0]; out[o + 1] = OUTLINE_RGB[1]; out[o + 2] = OUTLINE_RGB[2]
        out[o + 3] = Math.max(clamp255(a), 235)
      } else {
        out[o] = data[i]; out[o + 1] = data[i + 1]; out[o + 2] = data[i + 2]
        out[o + 3] = clamp255(alpha[p])
      }
    }
  }

  const scale = target.legacyHeight / cropH
  const outW = Math.round(cropW * scale), outH = target.legacyHeight
  const finalBuf = await sharp(out, { raw: { width: cropW, height: cropH, channels: 4 } })
    .resize(outW, outH, { kernel: 'lanczos3' })
    .png()
    .toBuffer()

  if (!checkOnly) {
    writeFileSync(join(sourceDir, target.output), finalBuf)
  }
  console.log(`${target.source} -> ${target.output}: crop ${cropW}x${cropH} -> ${outW}x${outH} (scale ${scale.toFixed(3)})`)

  // Self-check sheets: the artwork over red, navy, and a checkerboard.
  mkdirSync(checkDir, { recursive: true })
  const base = sharp(finalBuf).ensureAlpha().raw()
  const { data: cd, info } = await base.toBuffer({ resolveWithObject: true })
  for (const [kind, maker] of [
    ['red', () => ({ r: 255, g: 0, b: 0 })],
    ['navy', () => ({ r: 8, g: 15, b: 39 })],
  ]) {
    const bg = Buffer.alloc(info.width * info.height * 4)
    for (let p = 0; p < info.width * info.height; p++) {
      const { r, g, b } = maker()
      bg[p * 4] = r; bg[p * 4 + 1] = g; bg[p * 4 + 2] = b; bg[p * 4 + 3] = 255
    }
    for (let p = 0; p < info.width * info.height; p++) {
      const a = cd[p * 4 + 3] / 255
      for (let c = 0; c < 3; c++) {
        bg[p * 4 + c] = Math.round(bg[p * 4 + c] * (1 - a) + cd[p * 4 + c] * a)
      }
    }
    const name = target.output.replace('.png', `-${kind}.png`)
    await sharp(bg, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png().toFile(join(checkDir, name))
  }
  const checkSize = 12
  const checker = Buffer.alloc(info.width * info.height * 4)
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const p = y * info.width + x
      const light = ((x / checkSize | 0) + (y / checkSize | 0)) % 2 === 0
      checker[p * 4] = light ? 235 : 160
      checker[p * 4 + 1] = light ? 235 : 160
      checker[p * 4 + 2] = light ? 235 : 160
      checker[p * 4 + 3] = 255
    }
  }
  for (let p = 0; p < info.width * info.height; p++) {
    const a = cd[p * 4 + 3] / 255
    for (let c = 0; c < 3; c++) {
      checker[p * 4 + c] = Math.round(checker[p * 4 + c] * (1 - a) + cd[p * 4 + c] * a)
    }
  }
  await sharp(checker, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png().toFile(join(checkDir, target.output.replace('.png', '-checker.png')))
}

for (const target of TARGETS) {
  await processTarget(target)
}
console.log(checkOnly ? 'check sheets written to assets/cutout-check/' : 'cutouts written to assets/src/')
