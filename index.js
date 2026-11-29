import { Plugin } from '@opencode/plugin'
import { setupMemory } from './src/lifecycle.js'
import { provision } from './src/providers.js'

export default Plugin.define({
  id: 'opencode-cloud-memory',
  async setup(ctx) {
    // Machine-level opt-in: a repository config alone cannot activate storage.
    if (!process.env.OCM_PROVIDER) return
    return setupMemory(ctx, await provision(process.env))
  },
})
