/**
 * Asset embedding pipeline for the phoebe-atelier skin.
 *
 * Drop canonical PNGs into assets/src/, then run `pnpm generate`:
 * each source is converted to webp (sharp, q85, alpha preserved) and
 * embedded as a base64 data URI into the typed asset modules the client
 * imports. `node scripts/generate-assets.mjs --placeholders` emits a 1x1
 * transparent webp for every slot so the bundle compiles before real
 * artwork exists.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const skinRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = join(skinRoot, 'assets', 'src')
const clientDir = join(skinRoot, 'src', 'client')
const placeholders = process.argv.includes('--placeholders')

/** 1x1 transparent webp — keeps the bundle compilable before real art. */
const PLACEHOLDER_WEBP = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='

/**
 * [source file name, output module, export name, doc comment]
 * Export names must match the imports in src/client/index.ts exactly.
 */
const GROUPS = [
  {
    file: 'background-art.generated.ts',
    header: `/**
 * Generated palace backdrops and independent character layers. Drop the
 * canonical PNGs into assets/src/ and run pnpm run generate.
 */`,
    assets: [
      ['palace-light.png', 'PHOEBE_ATELIER_PALACE_LIGHT', 'Pale-cathedral palace backdrop (light theme).'],
      ['palace-dark.png', 'PHOEBE_ATELIER_PALACE_DARK', 'Starlit cathedral palace backdrop (dark theme).'],
      ['main-left.png', 'PHOEBE_ATELIER_MAIN_LEFT', 'Left character layer (strings pose).'],
      ['main-right.png', 'PHOEBE_ATELIER_MAIN_RIGHT', 'Right character layer (halo pose).'],
      ['scene-altar-heart.png', 'PHOEBE_ATELIER_SCENE_ALTAR_HEART', 'Heart-altar scene variant (light theme scene switch).'],
      ['scene-nave.png', 'PHOEBE_ATELIER_SCENE_NAVE', 'Nave corridor scene variant (light theme scene switch).'],
      ['scene-bright.png', 'PHOEBE_ATELIER_SCENE_BRIGHT', 'Bright hall scene variant (light theme scene switch).'],
    ],
  },
  {
    file: 'vision-art.generated.ts',
    header: `/**
 * Generated third character form, seated for the model-family swap
 * (customization 「根据所选模型显示立绘」). Regenerate after replacing the
 * source PNG.
 */`,
    assets: [
      ['main-vision.png', 'PHOEBE_ATELIER_MAIN_RIGHT_VISION', 'Resonance-liberated character layer (vision form).'],
    ],
  },
  {
    file: 'chrome-art.generated.ts',
    header: `/**
 * Generated ornamental chrome rasters: trims, crest, frames, and the
 * sidebar corner curl. Regenerate after replacing any source PNG.
 */`,
    assets: [
      ['bottom-crest.png', 'PHOEBE_ATELIER_BOTTOM_CREST', 'Raster bottom-center crest.'],
      ['bottom-trim-tile.png', 'PHOEBE_ATELIER_BOTTOM_TRIM_TILE', 'Seamless bottom trim tile.'],
      ['composer-crest.png', 'PHOEBE_ATELIER_COMPOSER_CREST', 'Small holy crest seated on the composer top border.'],
      ['frame-gem.png', 'PHOEBE_ATELIER_FRAME_GEM', 'Diamond knot for the sidebar frame edge midpoints (horizontal).'],
      ['frame-gem-v.png', 'PHOEBE_ATELIER_FRAME_GEM_V', 'Diamond knot for the sidebar frame edge midpoints (vertical).'],
      ['composer-frame.png', 'PHOEBE_ATELIER_COMPOSER_FRAME', 'Hollow porcelain-and-halo plate laid over the live composer controls.'],
      ['settings-frame.png', 'PHOEBE_ATELIER_SETTINGS_FRAME', 'Hollow raster frame laid over the settings surface.'],
      ['sidebar-corner.png', 'PHOEBE_ATELIER_SIDEBAR_CORNER', 'Raster sidebar corner curl (mirrored to four corners by CSS).'],
    ],
  },
  {
    file: 'workspace-art.generated.ts',
    header: `/**
 * Generated workspace decorations: the selected-workspace ribbon
 * (border-image nine-slice) and the header crest shield.
 */`,
    assets: [
      ['workspace-ribbon.png', 'PHOEBE_ATELIER_WORKSPACE_RIBBON', 'Raster ribbon plate for the selected workspace row (border-image).'],
      ['workspace-shield.png', 'PHOEBE_ATELIER_WORKSPACE_SHIELD', 'Raster crest shield for the workspace header.'],
    ],
  },
  {
    file: 'art.ts',
    header: `/**
 * Generated sidebar and ornamental raster assets. The full-viewport day and
 * night backgrounds are generated separately from the source PNG files.
 */`,
    assets: [
      ['chibi.png', 'PHOEBE_ATELIER_CHIBI', 'Chibi sidebar mascot.'],
      ['bow.png', 'PHOEBE_ATELIER_BOW_CLEAN', 'Halo-knot ornament above the conversation title.'],
      ['new-session.png', 'PHOEBE_ATELIER_NEW_SESSION', 'Raster porcelain-and-filigree plate for the live new-session control (border-image nine-slice).'],
      ['sidebar-swag.png', 'PHOEBE_ATELIER_SIDEBAR_SWAG', 'Transparent U-shaped string-and-halo ornament above the live Plan button.'],
      ['top-trim-tile.png', 'PHOEBE_ATELIER_TOP_TRIM_TILE', 'Continuous moon-white, gold, and string strip for the global top edge.'],
      ['icon.png', 'PHOEBE_ATELIER_ICON', 'Raster halo crop used as the skin favicon.'],
    ],
  },
]

const reports = []
let failures = 0

/** Convert one PNG to a webp base64 data URI (or return the placeholder). */
async function embed(sourceName) {
  const source = join(sourceDir, sourceName)
  if (placeholders) return { uri: `data:image/webp;base64,${PLACEHOLDER_WEBP}`, bytes: 47 }
  if (!existsSync(source)) {
    failures += 1
    return { missing: sourceName }
  }
  const { default: sharp } = await import('sharp')
  const webp = await sharp(source)
    .webp({ quality: 85, alphaQuality: 90, effort: 6 })
    .toBuffer()
  return { uri: `data:image/webp;base64,${webp.toString('base64')}`, bytes: webp.byteLength }
}

function renderModule(group, embedded) {
  const lines = [group.header, '']
  for (const [, name, doc] of group.assets) {
    lines.push(`/** ${doc} */`)
    lines.push(`export const ${name} = '${embedded[name].uri}'`)
    lines.push('')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

mkdirSync(clientDir, { recursive: true })
for (const group of GROUPS) {
  const embedded = {}
  for (const [sourceName, name] of group.assets) {
    const result = await embed(sourceName)
    if (result.missing !== undefined) {
      console.error(`  missing source: assets/src/${result.missing} (export ${name})`)
      embedded[name] = { uri: `data:image/webp;base64,${PLACEHOLDER_WEBP}` }
      continue
    }
    embedded[name] = result
    reports.push(`${sourceName.padEnd(24)} -> ${name.padEnd(36)} ${(result.bytes / 1024).toFixed(1)} KB`)
  }
  const target = join(clientDir, group.file)
  writeFileSync(target, renderModule(group, embedded))
  console.log(`wrote src/client/${group.file}`)
}

// A stable content fingerprint helps notice accidental asset drift.
const digest = createHash('sha256')
for (const group of GROUPS) {
  const content = readFileSync(join(clientDir, group.file))
  digest.update(group.file)
  digest.update(content)
}
console.log(`asset digest: ${digest.digest('hex').slice(0, 16)}`)
if (reports.length > 0) console.log(`\n${reports.join('\n')}`)
if (failures > 0 && !placeholders) {
  console.error(`\n${failures} source(s) missing — those exports keep placeholders until you add them.`)
  process.exitCode = 1
}
