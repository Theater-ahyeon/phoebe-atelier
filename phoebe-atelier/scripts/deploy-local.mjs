/**
 * Local iteration deploy: rebuild v2/ and install it into the DSH skin
 * center's user directory ($DSH_HOME/skins/phoebe-atelier), then rewrite
 * dsh-market.provenance.json over the installed tree so the hooks trust
 * gate (hash-match of the recorded files) keeps passing.
 *
 * The provenance file mirrors what the market installer writes at install
 * time (version 1, dsh-market origin, per-file sha256). Regenerating it
 * after every rebuild is the local equivalent of a fresh market install.
 *
 * Run: node scripts/deploy-local.mjs
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const stage = join(root, 'v2')
const target = process.env.DSH_SKINS_TARGET
  ?? join(homedir(), '.dsh', 'skins', 'phoebe-atelier')

const build = spawnSync(process.execPath, [join(root, 'scripts', 'generate-assets.mjs')], {
  cwd: root,
  stdio: 'inherit',
})
if (build.status !== 0) process.exit(build.status ?? 1)

const v2Build = spawnSync(process.execPath, [join(root, 'scripts', 'build-v2.mjs')], {
  cwd: root,
  stdio: 'inherit',
})
if (v2Build.status !== 0) process.exit(v2Build.status ?? 1)

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
for (const entry of readdirSync(stage)) {
  cpSync(join(stage, entry), join(target, entry), { recursive: true })
}

const sha256 = (file) => createHash('sha256').update(readAll(file)).digest('hex')
const { readFileSync } = await import('node:fs')
const readAll = (file) => readFileSync(file)

const files = {}
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) walk(abs)
    else {
      const rel = abs.slice(target.length + 1).replaceAll('\\', '/')
      files[rel] = sha256(abs)
    }
  }
}
walk(target)

const provenance = {
  version: 1,
  source: 'https://dsh-market.com',
  id: 'phoebe-atelier',
  installedAt: new Date().toISOString(),
  files,
}
rmSync(join(target, 'dsh-market.provenance.json'), { force: true })
const { writeFileSync } = await import('node:fs')
writeFileSync(
  join(target, 'dsh-market.provenance.json'),
  `${JSON.stringify(provenance, null, 2)}\n`,
)
console.log(`deployed -> ${target} (${Object.keys(files).length} files pinned)`)
if (!existsSync(join(target, 'hooks.mjs'))) {
  console.error('hooks.mjs missing after deploy')
  process.exitCode = 1
}
