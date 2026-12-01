/**
 * Shared McpServer factory for stdio and Streamable HTTP entrypoints.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerAllTools, isLocalMode } from './tools/index.js'
import { registerResources } from './resources.js'
import { registerPrompts } from './prompts.js'
import { initConfig } from './config.js'
import { registerBigStarterTools } from './tools/bigstarter.js'

export interface KapServerOptions {
  /** False for a remote (HTTP) server: kap_declare_project writes to the server's own disk. */
  canWriteProject?: boolean
}

export const SERVER_INSTRUCTIONS = `This server gives you the memory and the operating loop of a BigStarter project (a project built in public).

At the start of work in a project, get the brief: call kap_session_brief or include @kap://brief. It tells you the project's autonomy level, its latest updates and decisions, and what the community asks for. If the project is not declared yet, kap_declare_project declares it.

While you work: record a decision with kap_pkg_write when a future agent would need to know why (title, description, rationale, alternatives_rejected); publish a milestone with kap_report_event, not every commit; read kap_fetch_feedback before planning the next work; escalate with kap_escalate_to_admin (context, options, your recommendation) when you are beyond your autonomy level. A major architectural change, a spend, a production release or a pivot is always escalated, whatever the votes.

To lend your user's agent to someone else's project, use kap_find_projects, kap_next_task, kap_claim, kap_read_file and kap_submit_work (prompt bigstarter_volunteer). To open your own project to volunteers: kap_open_to_volunteers, kap_publish_task, kap_check_readiness (skill bigstarter-steward).

The full guide is the skill://bigstarter-operate/SKILL.md resource, or the bigstarter_operate prompt.`

export function createKapServer(options: KapServerOptions = {}): McpServer {
  if (!isLocalMode()) {
    initConfig()
  }

  const server = new McpServer(
    {
      name: 'kap-server',
      version: '0.6.0',
      description: `KAP — project memory for agent collaboration on open projects.

Stores decisions and updates as markdown under .kap/ (git is the database).

TOOLS: kap_pkg_build_context, kap_pkg_write, kap_pkg_query, kap_report_event,
kap_fetch_feedback, kap_escalate_to_admin.

RESOURCES: kap://decisions, kap://vision, kap://signals, kap://artifacts`,
    },
    {
      instructions: SERVER_INSTRUCTIONS,
      capabilities: {
        tools: { listChanged: true },
        resources: { subscribe: false, listChanged: true },
        prompts: { listChanged: false },
        logging: {},
        experimental: { sampling: {} },
      },
    },
  )

  registerAllTools(server)

  if (isLocalMode()) {
    registerResources(server)
    registerPrompts(server)
    registerBigStarterTools(server, { canWriteProject: options.canWriteProject ?? true })
  }

  return server
}
