import { clientBundle } from './build/tsdown.client.ts'

export default clientBundle('@dsh-external/dsh-client-ui-skin-phoebe-atelier', ['src/index.ts'], {
  portableCssModuleIds: true,
})
