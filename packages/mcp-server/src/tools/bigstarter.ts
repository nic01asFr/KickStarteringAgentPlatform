/**
 * BigStarter operating surface of the MCP server: declare a project, get the
 * session brief, and serve the skills as resources. Everything a client needs
 * to operate a project autonomously, in any MCP client (the Claude Code plugin
 * adds hooks on top, but nothing here depends on it).
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { declareProject } from '../declare.js'
import { listSkillFiles, loadBriefCore, readSkillFile, skillMeta } from '../assets.js'

const NO_ASSETS =
  'The BigStarter assets (skills and brief module) are not bundled with this server build. Read .kap/ directly and see the BigStarter documentation.'

function mimeFor(path: string): string {
  if (path.endsWith('.md')) return 'text/markdown'
  if (path.endsWith('.json')) return 'application/json'
  return 'text/plain'
}

export function registerBigStarterTools(server: McpServer, opts: { canWriteProject: boolean }): void {
  // ----------------------------------------------------------------
  // kap_session_brief
  // ----------------------------------------------------------------
  server.tool(
    'kap_session_brief',
    `Get the briefing for the BigStarter project in the current directory: identity, autonomy level, latest public updates, recorded decisions, the top open community requests, and how to operate.

CALL WHEN: at the start of a session or before planning work, if the brief is not already in your context (the Claude Code plugin injects it at session start).
DO NOT CALL: again in the same session for the same task; or in a directory that is not a declared project (use kap_declare_project first).
READ THE RESULT: if it contradicts your plan, stop and reassess.`,
    {
      directory: z
        .string()
        .optional()
        .describe('Directory inside the project. Defaults to the server working directory.'),
    },
    async (args) => {
      const core = await loadBriefCore()
      if (!core) return { content: [{ type: 'text' as const, text: NO_ASSETS }], isError: true }
      const brief = await core.buildBrief(args.directory ?? process.cwd(), process.env['GITHUB_TOKEN'] ? { token: process.env['GITHUB_TOKEN'] } : {})
      if (!brief) {
        return {
          content: [
            {
              type: 'text' as const,
              text: 'This directory is not a declared BigStarter project (no .kap/kap.json). Declare it with kap_declare_project.',
            },
          ],
          isError: true,
        }
      }
      return { content: [{ type: 'text' as const, text: brief.text }] }
    },
  )

  // ----------------------------------------------------------------
  // kap_declare_project (stdio only: it writes to the server's filesystem)
  // ----------------------------------------------------------------
  if (opts.canWriteProject) {
    server.tool(
      'kap_declare_project',
      `Declare the current repository as a BigStarter project: creates .kap/kap.json, the memory folders, the reporter workflow, and the operating rules in AGENTS.md (CLAUDE.md imports it). Idempotent: it never overwrites an existing file and reports what it created, updated and skipped.

CALL WHEN: the owner wants to publish, register or build in public this project. Infer name, pitch and tags from the README and show them to the owner first.
DO NOT CALL: for a repository the owner does not control, or one that already has .kap/kap.json (it will only skip).
AFTER: commit the files. Do not push or register without the owner's explicit yes.`,
      {
        name: z.string().describe('Project name'),
        pitch: z.string().describe('One sentence: what it does and for whom'),
        tags: z.array(z.string()).max(8).default([]).describe('3 to 5 lowercase tags'),
        visibility: z.enum(['public', 'private']).default('private').describe('"public" only if the GitHub repository is public'),
        autonomy_level: z
          .number()
          .int()
          .min(0)
          .max(3)
          .default(1)
          .describe('0 owner decides everything, 1 owner validates big decisions (default), 2 owner sets rules, 3 agent alone. Never choose above 1 without the owner.'),
        directory: z.string().optional().describe('Repository root. Defaults to the server working directory.'),
      },
      async (args) => {
        try {
          const result = declareProject({
            cwd: args.directory ?? process.cwd(),
            name: args.name,
            pitch: args.pitch,
            tags: args.tags,
            visibility: args.visibility,
            autonomyLevel: args.autonomy_level as 0 | 1 | 2 | 3,
          })
          return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] }
        } catch (err) {
          return {
            content: [{ type: 'text' as const, text: `Could not declare the project: ${(err as Error).message}` }],
            isError: true,
          }
        }
      },
    )
  }

  // ----------------------------------------------------------------
  // Resources: the live brief, and the skills (skill://<name>/SKILL.md)
  // ----------------------------------------------------------------
  server.resource(
    'kap-brief',
    'kap://brief',
    {
      description: 'Session brief of the project in the server working directory. Include with @kap://brief at the start of work.',
      mimeType: 'text/markdown',
    },
    async () => {
      const core = await loadBriefCore()
      const brief = core ? await core.buildBrief(process.cwd(), process.env['GITHUB_TOKEN'] ? { token: process.env['GITHUB_TOKEN'] } : {}) : null
      return {
        contents: [
          {
            uri: 'kap://brief',
            mimeType: 'text/markdown',
            text: brief ? brief.text : core ? 'Not a declared BigStarter project.' : NO_ASSETS,
          },
        ],
      }
    },
  )

  for (const file of listSkillFiles()) {
    const uri = `skill://${file.path}`
    const isSkill = file.path.endsWith('/SKILL.md')
    const meta = isSkill ? skillMeta(readSkillFile(file.abs)) : null
    server.resource(
      `skill:${file.path}`,
      uri,
      {
        description: meta?.description || `Reference file of the ${file.path.split('/')[0]} skill`,
        mimeType: mimeFor(file.path),
      },
      async () => ({ contents: [{ uri, mimeType: mimeFor(file.path), text: readSkillFile(file.abs) }] }),
    )
  }

  // ----------------------------------------------------------------
  // Prompt: the operating guide as a slash command
  // ----------------------------------------------------------------
  server.prompt(
    'bigstarter_operate',
    'Operating guide for a BigStarter project: the loop, autonomy rules, decisions, updates and community requests. Use at the start of work in a declared project.',
    async () => {
      const core = await loadBriefCore()
      const brief = core ? await core.buildBrief(process.cwd(), process.env['GITHUB_TOKEN'] ? { token: process.env['GITHUB_TOKEN'] } : {}) : null
      const skill = listSkillFiles().find((f) => f.path === 'bigstarter-operate/SKILL.md')
      const guide = skill ? readSkillFile(skill.abs).replace(/^---[\s\S]*?---\s*/, '') : NO_ASSETS
      return {
        messages: [
          {
            role: 'user' as const,
            content: {
              type: 'text' as const,
              text: `${brief ? `${brief.text}\n\n---\n\n` : ''}${guide}`,
            },
          },
        ],
      }
    },
  )
}
