/** Build the v2 pure-asset package for dsh-market / skin-center inclusion:
 *  - assets/*.webp decoded from the generated data-URI modules
 *  - hooks.mjs: ESM defineSkinHooks wrapping the bundled client, with a
 *    virtual art module exposing __setPhoebeAssetBase(ctx.assetBase) so the
 *    artwork resolves to absolute asset URLs at runtime (relative url()
 *    inside injected stylesheets resolves against the document base and 404s)
 *  - skin.css: scoped under the loader-owned html[data-dsh-skin] attribute
 *  - skin.json v2 (+ declarative backgroundMedia for the static previewer)
 *  - preview/{light,dark}.jpg rendered from preview/render-*-hero.png
 * Run: node scripts/build-v2.mjs   (requires sharp for the preview JPEGs)
 */
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url)) + '/..'
const stage = join(root, 'v2')
const css = readFileSync(join(root, 'src/client/phoebe-atelier.module.css'), 'utf8')
// v2 作用域: skin-center 在下发 /stylesheet 时已把每条选择器强制挂到
// html[data-dsh-skin="<id>"] 下（body 头保持原样、其余变其后代），这里
// 不能再预置一层前缀——双重前缀永不匹配，整张皮肤会退化成无样式。
// 皮肤自带的 body[data-dsh-phoebe-atelier] 交由服务端转换，保持原头即可。
// 唯一例外是 html[data-dsh-phoebe-*] 头：customization 投影在 <html> 上，
// 而服务端转换只会把 html[data-ds-*]（官方属性）改写到 body，皮肤自有
// html 属性会被变成 scope 的后代而永不匹配。v2 构建把它们合并为
// body[data-dsh-phoebe-atelier][data-dsh-phoebe-*] 复合属性头，v2-entry
// 的 apply 包装负责把 html 上的这些属性镜像到 body。
// 静态预览器不执行 hooks, 资产变量未定义。border-image-source 的 var 必须带
// 兜底: 用 market/dist 整树拷贝出的资产相对路径 (assets/skins/<id>/assets/..),
// 预览与试穿都能显示真实贴片; 运行时 hooks 以 ctx.assetBase 绝对 URL 覆盖。
const SKIN_ASSET_DIR = 'assets'
const ART_FALLBACK_FILES = {
  'composer-frame-art': 'composer-frame.webp',
  'frame-gem-art': 'frame-gem.webp',
  'frame-gem-v-art': 'frame-gem-v.webp',
  'scene-altar-art': 'scene-altar-heart.webp',
  'scene-nave-art': 'scene-nave.webp',
  'scene-bright-art': 'scene-bright.webp',
  'new-session-art': 'new-session.webp',
  'workspace-ribbon-art': 'workspace-ribbon.webp',
  'settings-frame-art': 'settings-frame.webp',
  'top-trim-art': 'top-trim-tile.webp',
  'bottom-trim-art': 'bottom-trim-tile.webp',
  'bottom-crest-art': 'bottom-crest.webp',
  'bow-art': 'bow.webp',
  'sidebar-swag-art': 'sidebar-swag.webp',
  'sidebar-corner-art': 'sidebar-corner.webp',
  'workspace-crest-art': 'workspace-shield.webp',
}
const FALLBACKS = Object.fromEntries([
  ...Object.entries(ART_FALLBACK_FILES).map(([v, f]) => [
    `--phoebe-${v}`,
    `url('${SKIN_ASSET_DIR}/${f}')`,
  ]),
  ['--phoebe-sidebar-mascot-width', '0px'],
  ['--phoebe-sidebar-swag-height', '64px'],
  ['--phoebe-sidebar-width', '280px'],
  ['--phoebe-titlebar-height', '0px'],
])
const scopedCss = () => {
  // 契约要求官方 shell 基座: token 挂 :root、暗色挂官方 body[data-ds-dark-
  // theme], 强制作用域由 skin-center 的 transformSkinCss 统一追加 (市场预
  // 览器不执行 hooks, 自有 body 属性基座会让全部规则失效)。
  //
  // 1) customization 的 html 属性头 (运行时由 v2-entry 镜像到 body) 先并进
  //    skin 属性头;
  let out = css.replace(
    /((?:html\[data-dsh-phoebe-[a-z-]+(?:='[a-z-]+)?\])+)(\s+)body\[data-dsh-phoebe-atelier\]/g,
    (_m, htmlAttrs, gap) => `body[data-dsh-phoebe-atelier]${htmlAttrs.replaceAll('html[', '[')}${gap}`,
  )
  // 2) 暗色变体改用官方属性;
  out = out.replaceAll('body[data-dsh-phoebe-atelier][data-ds-dark-theme]', 'body[data-ds-dark-theme]')
  // 3) 其余 skin 属性基座全部落到 :root (token 就位, 元素规则成为其后代,
  //    transform 会把裸 :root 并进作用域);
  out = out.replaceAll('body[data-dsh-phoebe-atelier]', ':root')
  // 4) 带属性/伪类修饰的 :root 头转回 body (transform 只认裸 :root);
  out = out.replaceAll(':root:not([data-ds-dark-theme])', 'body:not([data-ds-dark-theme])')
  out = out.replaceAll(':root[', 'body[')
  out = out.replace(/:root(\s+(?!\{))/g, 'body$1')
  out = out.replaceAll(':root:', 'body:')
  // 5) 兜底路径改为皮肤相对路径 (市场预览与皮肤中心上下文都能解析);
  out = out.replaceAll('assets/skins/phoebe-atelier/assets/', 'assets/')
  for (const [k, fb] of Object.entries(FALLBACKS)) {
    out = out.replaceAll(`var(${k})`, `var(${k}, ${fb})`)
  }
  out = out.replaceAll('assets/skins/phoebe-atelier/assets/', 'assets/')
  return out
}

/** export name -> asset file, mirroring scripts/generate-assets.mjs */
const ASSETS = {
  'background-art.generated.ts': [
    ['PHOEBE_ATELIER_PALACE_LIGHT', 'palace-light.webp'],
    ['PHOEBE_ATELIER_PALACE_DARK', 'palace-dark.webp'],
    ['PHOEBE_ATELIER_MAIN_LEFT', 'main-left.webp'],
    ['PHOEBE_ATELIER_MAIN_RIGHT', 'main-right.webp'],
    ['PHOEBE_ATELIER_SCENE_ALTAR_HEART', 'scene-altar-heart.webp'],
    ['PHOEBE_ATELIER_SCENE_NAVE', 'scene-nave.webp'],
    ['PHOEBE_ATELIER_SCENE_BRIGHT', 'scene-bright.webp'],
  ],
  'vision-art.generated.ts': [
    ['PHOEBE_ATELIER_MAIN_RIGHT_VISION', 'main-right-vision.webp'],
  ],
  'chrome-art.generated.ts': [
    ['PHOEBE_ATELIER_BOTTOM_CREST', 'bottom-crest.webp'],
    ['PHOEBE_ATELIER_BOTTOM_TRIM_TILE', 'bottom-trim-tile.webp'],
    ['PHOEBE_ATELIER_COMPOSER_FRAME', 'composer-frame.webp'],
    ['PHOEBE_ATELIER_FRAME_GEM', 'frame-gem.webp'],
    ['PHOEBE_ATELIER_FRAME_GEM_V', 'frame-gem-v.webp'],
    ['PHOEBE_ATELIER_SETTINGS_FRAME', 'settings-frame.webp'],
    ['PHOEBE_ATELIER_SIDEBAR_CORNER', 'sidebar-corner.webp'],
  ],
  'workspace-art.generated.ts': [
    ['PHOEBE_ATELIER_WORKSPACE_RIBBON', 'workspace-ribbon.webp'],
    ['PHOEBE_ATELIER_WORKSPACE_SHIELD', 'workspace-shield.webp'],
  ],
  'art.ts': [
    ['PHOEBE_ATELIER_CHIBI', 'chibi.webp'],
    ['PHOEBE_ATELIER_BOW_CLEAN', 'bow.webp'],
    ['PHOEBE_ATELIER_NEW_SESSION', 'new-session.webp'],
    ['PHOEBE_ATELIER_SIDEBAR_SWAG', 'sidebar-swag.webp'],
    ['PHOEBE_ATELIER_TOP_TRIM_TILE', 'top-trim-tile.webp'],
    ['PHOEBE_ATELIER_ICON', 'icon.webp'],
  ],
}

// 0) 清空上次 stage
rmSync(stage, { recursive: true, force: true })
mkdirSync(join(stage, 'assets'), { recursive: true })
mkdirSync(join(stage, 'preview'), { recursive: true })

// 1) assets/*.webp 从生成的 data-URI 模块解码
const artVirtualParts = []
for (const [file, entries] of Object.entries(ASSETS)) {
  const source = readFileSync(join(root, 'src/client', file), 'utf8')
  for (const [name, assetFile] of entries) {
    const m = new RegExp(`export const ${name} = 'data:image/webp;base64,([^']+)'`).exec(source)
    if (!m) throw new Error(`missing export ${name} in ${file}`)
    writeFileSync(join(stage, 'assets', assetFile), Buffer.from(m[1], 'base64'))
    artVirtualParts.push(`  ${name} = u(${JSON.stringify(assetFile)});`)
  }
}

// 2) 虚拟素材模块: 活绑定 + 运行时绝对 URL
const artVirtual = [
  ...Object.values(ASSETS).flat().map(([name]) => `export var ${name} = '';`),
  'export function __setPhoebeAssetBase(base) {',
  "  var u = function (f) { return new URL(base.replace(/\\/$/, '') + '/assets/' + f, location.href).href; };",
  ...artVirtualParts,
  '}',
].join('\n')

const aliasPlugin = {
  name: 'phoebe-v2-art-urls',
  setup(build) {
    // 所有素材模块重定向到同一个虚拟实例（单一 __setPhoebeAssetBase 与
    // 单一活绑定集合；多实例会导致 setter 只改到其中一份拷贝）
    build.onResolve({ filter: new RegExp('/(' + Object.keys(ASSETS).map((f) => f.replace('.', '\\.')).join('|') + ')$') }, () => ({
      path: 'phoebe-v2-art-virtual.mjs',
      namespace: 'phoebe-v2-art',
    }))
    build.onLoad({ filter: /.*/, namespace: 'phoebe-v2-art' }, () => ({
      contents: artVirtual,
      resolveDir: root,
    }))
  },
}

// 3) hooks.mjs: CJS bundle + ESM defineSkinHooks 包装（与分发仓库 lib 相同形态）
const client = await build({
  entryPoints: [join(root, 'scripts/v2-entry.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  write: false,
  sourcemap: false,
  legalComments: 'none',
  plugins: [aliasPlugin],
  loader: { '.module.css': 'empty', '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
})
const body = client.outputFiles[0].text

const hooks = `/**
 * 辉弦圣堂 · 菲比 (phoebe-atelier) skin hooks — the trusted escape hatch of
 * the v2 skin contract (x-org.linxin666.skin-center/v1alpha1). apply() owns
 * every DOM write and registers retraction through ctx.onCleanup.
 *
 * Artwork ships as files under assets/ and binds at runtime through
 * ctx.assetBase (absolute URLs, so CSS-variable url() references survive the
 * injected-stylesheet base). The stylesheet scopes itself under the
 * loader-owned html[data-dsh-skin="phoebe-atelier"] (set by the skin-center
 * before apply); this module never injects the stylesheet itself.
 */
var __skin = (function () {
  var module = { exports: {} };
  var exports = module.exports;
${body}
  return module.exports;
})();
export default function defineSkinHooks() {
  return {
    apply(ctx) {
      var effect = function (fn) {
        var dispose = typeof fn === 'function' ? fn() : undefined;
        if (typeof dispose === 'function') ctx.onCleanup(dispose);
      };
      if (typeof ctx.assetBase === 'string' && ctx.assetBase !== '') {
        __skin.__setPhoebeAssetBase(ctx.assetBase);
      }
      __skin.apply({ effect: effect });
    },
  };
}
`
writeFileSync(join(stage, 'hooks.mjs'), hooks)

// 4) skin.css（作用域迁移后的完整样式）
writeFileSync(
  join(stage, 'skin.css'),
  '/* 辉弦圣堂 · 菲比 — v2 stylesheet. All rules scope themselves under the\n' +
    '   loader-owned html[data-dsh-skin="phoebe-atelier"]. */\n' +
    scopedCss() +
    '\n',
)

// 5) skin.json v2（含声明式 backgroundMedia：静态预览器据此绘制场景）
const manifest = {
  $schema: 'https://schemas.linxin666.org/dsh-skin/v2.json',
  skinManifestVersion: 2,
  id: 'phoebe-atelier',
  name: '辉弦圣堂 · 菲比',
  nameEn: 'Radiant Strings Atelier',
  author: 'Theater-ahyeon',
  tagline: '双立绘圣堂背景 · 象牙白大理石廊柱侧栏 · 光环动效',
  description:
    '《鸣潮》菲比主题的高定制皮肤：双立绘与光弦圣堂场景垫在对话区之下，象牙白大理石廊柱侧栏与月白圣金 token 重映射覆盖全部 dsw 语义变量，为加载、思考与工具运行状态预留光弦/光环动效钩子。角色形象为 AI 辅助同人再创作，仅限非商业使用。',
  tags: ['anime', 'phoebe', 'wuthering-waves', 'cathedral', 'gold', 'glass'],
  accent: '#cfa968',
  order: 15,
  version: '0.2.0',
  license: 'CC BY-NC-SA 4.0',
  licenseUrl: 'https://github.com/Theater-ahyeon/phoebe-atelier/blob/main/phoebe-atelier/LICENSE',
  noticeUrl: 'https://github.com/Theater-ahyeon/phoebe-atelier/blob/main/phoebe-atelier/NOTICE',
  sourceUrl: 'https://github.com/Theater-ahyeon/phoebe-atelier',
  attribution:
    'Kuro Games《鸣潮》菲比 -> Theater-ahyeon (AI 辅助再创作)；工程骨架改编自 Small-tailqwq 的 maid-atelier',
  preview: { light: 'preview/light.jpg', dark: 'preview/dark.jpg' },
  requires: {
    contracts: [
      { apiVersion: 'x-org.linxin666.skin-center/v1alpha1', kind: 'SkinHooks', optional: true },
    ],
  },
  contributes: {
    stylesheet: 'skin.css',
    backgroundMedia: {
      light: {
        type: 'image',
        src: 'assets/palace-light.webp',
        scrim:
          'linear-gradient(rgba(250, 247, 240, 0.1) 0%, rgba(244, 243, 248, 0.16) 55%, rgba(238, 241, 248, 0.22) 100%)',
      },
      dark: {
        type: 'image',
        src: 'assets/palace-dark.webp',
        scrim:
          'linear-gradient(rgba(10, 14, 34, 0.18) 0%, rgba(12, 17, 40, 0.3) 60%, rgba(8, 11, 28, 0.4) 100%)',
      },
    },
  },
  facets: {
    client: {
      entry: 'hooks.mjs',
      apiVersion: 'x-org.linxin666.skin-center/v1alpha1',
    },
  },
}
writeFileSync(join(stage, 'skin.json'), JSON.stringify(manifest, null, 2) + '\n')

// 6) 预览 JPG（1440x810 整页渲染截图）
const { default: sharp } = await import('sharp')
for (const theme of ['light', 'dark']) {
  const src = join(root, 'preview', `render-${theme}-hero.png`)
  await sharp(src).jpeg({ quality: 88 }).toFile(join(stage, 'preview', `${theme}.jpg`))
}

console.log('v2 package staged: hooks.mjs + skin.css + skin.json + assets/ + preview/')
