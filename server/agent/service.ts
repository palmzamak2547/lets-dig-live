import { join } from 'node:path'
import type { Lang } from '../../src/core/lines.ts'
import { AudioIssue, exclusive, hash, readJson, writeJson } from '../audio/files.ts'
import { CreditBook } from '../audio/ledger.ts'
import { Provider } from '../audio/provider.ts'
import { library } from '../audio/voices.ts'
import { definition, NAME, validId, validVersion, verifyAgent } from './config.ts'

export type AgentOptions = { minutes: number; rate: number; voice?: string }
type Registration = { id: string; signature: string; dailyLimit: number; version?: string }
type Plan = ReturnType<typeof definition>

const disabled = { enabled: false, seconds: 0 }
const integer = (x?: string) => x && /^[1-9][0-9]*$/.test(x) ? Number(x) : 0
const options = (): AgentOptions => ({
  minutes: integer(process.env.ELEVEN_AGENT_MAX_MINUTES),
  rate: integer(process.env.ELEVEN_AGENT_CREDITS_PER_MINUTE),
  voice: process.env.ELEVEN_AGENT_VOICE_ID?.trim()
})

export class Companion extends Provider {
  private readonly path: string
  constructor(book = new CreditBook(), private readonly settings = options()) {
    super(book)
    this.path = join(book.dir, 'agent.json')
  }

  private async policy() {
    if (this.book.blocked) throw new AudioIssue(this.book.blocked)
    const { minutes, rate } = this.settings
    const hold = minutes * rate
    if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 5 ||
        !Number.isSafeInteger(rate) || rate < 1 || !Number.isSafeInteger(hold)) {
      throw new AudioIssue('agent-budget-required')
    }
    const voice = this.settings.voice || (await library(this.book.dir)).voices.echo?.id
    if (!voice || !/^[a-zA-Z0-9_-]{5,100}$/.test(voice)) throw new AudioIssue('agent-voice-required')
    return { seconds: minutes * 60, hold, voice }
  }

  private async registration(voice: string, seconds: number) {
    const saved = await readJson<Registration | null>(this.path, null)
    if (!saved) return null
    if (!validId(saved.id) || !Number.isInteger(saved.dailyLimit) || saved.dailyLimit < 1 ||
        saved.dailyLimit > 100000 || (saved.version !== undefined && !validVersion(saved.version))) {
      throw new AudioIssue('agent-registration-invalid')
    }
    const plan = definition(voice, seconds, saved.dailyLimit)
    if (hash(plan) !== saved.signature) throw new AudioIssue('agent-settings-changed')
    return { saved, plan }
  }

  private async preflight(hold: number) {
    if (!await this.book.canReserve(hold)) throw new AudioIssue('insufficient-credits')
    const estimate = await this.book.estimate({ companion: hold }, 'agent')
    if (estimate.available < hold) throw new AudioIssue('insufficient-credits')
    return estimate
  }

  private async inspect(id: string, plan: Plan) {
    const result = await this.invoke({
      path: '/v1/convai/agents/' + id, agent: { kind: 'inspect', id },
      params: { id }, purpose: 'agent-inspect', reserve: 0
    }, sdk => sdk.conversationalAi.agents.get(id))
    // Some versions return tool IDs instead of expanding inline declarations.
    // Resolve only the expected number, read-only, and verify every name and schema.
    const ids = result.data.conversationConfig.agent?.prompt?.toolIds ?? []
    if (ids.length && (ids.length !== plan.conversationConfig.agent!.prompt!.tools!.length ||
        new Set(ids).size !== ids.length || !ids.every(validVersion))) {
      throw new AudioIssue('agent-config-mismatch-tools')
    }
    const resolved = []
    for (const toolId of ids) {
      const { data } = await this.invoke({
        path: '/v1/convai/tools/' + toolId, agent: { kind: 'inspect-tool', id: toolId },
        params: { id: toolId }, purpose: 'agent-inspect-tool', reserve: 0
      }, sdk => sdk.conversationalAi.tools.get(toolId))
      if (data.id !== toolId || data.responseMocks?.length) throw new AudioIssue('agent-config-mismatch-tools')
      resolved.push(data.toolConfig)
    }
    return verifyAgent(result.data, id, plan, resolved)
  }

  /** CLI only. Save the new ID before readback so a failed GET can be retried without creating a duplicate. */
  async setup() {
    const { voice, seconds, hold } = await this.policy()
    // A cold SDK import can consume the entire file lock timeout on Windows.
    // Warm the module before competing for the lock. Only the second read,
    // inside the lock, may authorize registration or a retry of the readback.
    if (!(await this.registration(voice, seconds))?.saved.version) await import('@elevenlabs/elevenlabs-js')
    return exclusive(this.book.dir, 'agent-setup', async () => {
      const prior = await this.registration(voice, seconds)
      if (prior?.saved.version) return { name: NAME, created: false, seconds, hold }
      const estimate = await this.preflight(hold)
      const dailyLimit = Math.min(100000, Math.floor(estimate.cap / hold))
      const plan = prior?.plan ?? definition(voice, seconds, dailyLimit)
      let saved = prior?.saved
      if (!saved) {
        const result = await this.invoke({
          path: '/v1/convai/agents/create', agent: { kind: 'create' },
          // A single creation identity also blocks accidental repetition after a lost response.
          params: { name: NAME }, purpose: 'agent-create', reserve: 0
        }, sdk => sdk.conversationalAi.agents.create(plan))
        if (!validId(result.data.agentId)) throw new AudioIssue('agent-registration-invalid')
        saved = { id: result.data.agentId, signature: hash(plan), dailyLimit }
        await writeJson(this.path, saved)
      }
      saved.version = await this.inspect(saved.id, plan)
      await writeJson(this.path, saved)
      return { name: NAME, created: !prior, seconds, hold }
    })
  }

  /** Purely local. A matching registration is necessary but never sufficient to mint a token. */
  async status() {
    try {
      const { voice, seconds, hold } = await this.policy()
      const current = await this.registration(voice, seconds)
      if (current?.saved.version && await this.book.canReserve(hold)) return { enabled: true, seconds }
    } catch { /* Missing settings or unreadable state leave local play available. */ }
    return disabled
  }

  async session(lang: Lang) {
    const { voice, seconds, hold } = await this.policy()
    const current = await this.registration(voice, seconds)
    if (!current?.saved.version) throw new AudioIssue('agent-unregistered')
    const { id, version } = current.saved
    await this.preflight(hold)
    // Read the current policy again, then request the exact inspected version.
    // A concurrent dashboard edit cannot lengthen the token's conversation.
    if (await this.inspect(id, current.plan) !== version) throw new AudioIssue('agent-version-changed')
    const { data } = await this.invoke({
      path: '/v1/convai/conversation/token', agent: { kind: 'session', id, version },
      params: { id, version, seconds, lang }, purpose: 'agent-session-' + lang, reserve: hold
    }, sdk => sdk.conversationalAi.conversations.getWebrtcToken({ agentId: id, versionId: version }))
    if (typeof data.token !== 'string' || !/^[A-Za-z0-9._~-]{20,16384}$/.test(data.token) || !data.conversationId) {
      throw new AudioIssue('agent-token-unavailable')
    }
    return { token: data.token, seconds }
  }
}
