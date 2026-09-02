/**
 * v2 hooks entry (skin-center contract): re-exports the client apply()
 * plus the art-module asset-base setter. Used only by
 * scripts/build-v2.mjs; the v1 plugin build keeps src/client/index.ts as
 * its entry.
 *
 * __setPhoebeAssetBase lives on the shared virtual art module (see
 * scripts/build-v2.mjs aliasPlugin) and rewrites the art URL live
 * bindings before apply() runs.
 *
 * The v2 stylesheet is force-scoped by the skin-center CSS transform,
 * which can only express official (data-ds-*) html attributes on body.
 * The skin-owned customization projections (data-dsh-phoebe-*) stay on
 * <html> for the plugin flavor, so this wrapper mirrors them onto <body>
 * and retracts the mirrors with the activation's cleanup.
 */
import { apply as applyClient } from '../src/client/index.ts'
import { __setPhoebeAssetBase } from '../src/client/background-art.generated.ts'

export { __setPhoebeAssetBase }

const MIRRORED_ATTRS = [
  'data-dsh-phoebe-art',
  'data-dsh-phoebe-font',
  'data-dsh-phoebe-model-exit',
  'data-dsh-phoebe-model',
  'data-phoebe-scene',
]

export function apply(hostCtx: { effect(fn: () => () => void): void }): void {
  const mirror = (): void => {
    const html = document.documentElement
    const body = document.body
    for (const attr of MIRRORED_ATTRS) {
      const value = html.getAttribute(attr)
      if (value === null) body.removeAttribute(attr)
      else body.setAttribute(attr, value)
    }
  }
  const observer = new MutationObserver(mirror)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: MIRRORED_ATTRS,
  })
  applyClient({
    effect(fn) {
      const cleanup = fn()
      hostCtx.effect(() => () => {
        observer.disconnect()
        for (const attr of MIRRORED_ATTRS) document.body.removeAttribute(attr)
        if (typeof cleanup === 'function') cleanup()
      })
    },
  })
  mirror()
}
