// Copy the plugin's skills and shared brief module next to the build output,
// so the MCP server and the published package carry the same content as the
// Claude Code plugin (single source: plugins/bigstarter/).
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const plugin = join(here, '..', '..', '..', 'plugins', 'bigstarter')
const dist = join(here, '..', 'dist')

if (!existsSync(plugin)) {
  console.warn(`[bundle-plugin-assets] ${plugin} not found: building without skills and brief module`)
  process.exit(0)
}
mkdirSync(dist, { recursive: true })
rmSync(join(dist, 'skills'), { recursive: true, force: true })
cpSync(join(plugin, 'skills'), join(dist, 'skills'), { recursive: true })
for (const f of ['brief-core.mjs', 'volunteer-core.mjs', 'integrate.mjs']) cpSync(join(plugin, 'scripts', f), join(dist, f))
console.log('[bundle-plugin-assets] skills, brief-core.mjs, volunteer-core.mjs and integrate.mjs copied to dist/')
