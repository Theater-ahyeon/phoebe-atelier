/**
 * v2 hooks entry (skin-center contract): re-exports the client apply()
 * plus the art-module asset-base setter. Used only by
 * scripts/build-v2.mjs; the v1 plugin build keeps src/client/index.ts as
 * its entry.
 *
 * __setPhoebeAssetBase lives on the shared virtual art module (see
 * scripts/build-v2.mjs aliasPlugin) and rewrites the art URL live
 * bindings before apply() runs.
 */
export { apply } from '../src/client/index.ts'
export { __setPhoebeAssetBase } from '../src/client/background-art.generated.ts'
