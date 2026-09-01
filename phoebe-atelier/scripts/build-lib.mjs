/**
 * Production lib builder — replicates the tsdown.client.ts pipeline:
 * CJS closure-factory artifact for window.__ModuleLoader__.load, platform
 * externals resolved from the injected require, and runtime <style data-plugin>
 * CSS injection inside the factory body.
 */
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url)) + '/..'
const ID = '@dsh-external/dsh-client-ui-skin-phoebe-atelier'

const PLATFORM_EXTERNALS = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-web-react',
  '@deepseek-ai/dsh-client-ui-primitives', '@deepseek-ai/dsh-client-schema-form',
  '@deepseek-ai/dsh-client-runtime/client',
]

const css = readFileSync(join(root, 'src/client/phoebe-atelier.module.css'), 'utf8')

mkdirSync(join(root, 'lib'), { recursive: true })

// --- lib/client.js ---
const client = await build({
  entryPoints: [join(root, 'src/client/index.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  write: false,
  sourcemap: false,
  legalComments: 'none',
  external: PLATFORM_EXTERNALS,
  loader: { '.module.css': 'empty', '.css': 'empty' },
  define: {
    'process.env.NODE_ENV': '"production"',
  },
})
const body = client.outputFiles[0].text
const tagId = `${ID}/phoebe-atelier.module.css`
const injection = [
  `var css = ${JSON.stringify(css)};`,
  `if (typeof document !== 'undefined' && document.querySelector('style[data-plugin-css=' + JSON.stringify(${JSON.stringify(tagId)}) + ']' ) === null) {`,
  `  var tag = document.createElement('style');`,
  `  tag.dataset.plugin = ${JSON.stringify(ID)};`,
  `  tag.dataset.pluginCss = ${JSON.stringify(tagId)};`,
  `  tag.textContent = css;`,
  `  document.head.appendChild(tag);`,
  `}`,
].join('\n')
const banner = `window.__ModuleLoader__.load({ id: ${JSON.stringify(ID)}, factory: (require) => {`
const intro = 'var module = { exports: {} }; var exports = module.exports;'
const footer = `${injection}\nreturn module.exports; } });`
writeFileSync(join(root, 'lib/client.js'), `${banner}\n${intro}\n${body}\n${footer}\n`)

// --- lib/index.js ---
const host = await build({
  entryPoints: [join(root, 'src/index.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
  write: false,
  legalComments: 'none',
})
writeFileSync(join(root, 'lib/index.js'), host.outputFiles[0].text)
console.log('lib/client.js + lib/index.js written')
