// Calls Claude and returns the parsed JSON object from its reply.
//
// Default route: Claude Code in print mode (`claude -p`), which uses the owner's
// subscription login, no API key. Set CLAUDE_BIN if `claude` is not on the PATH.
// Second route: the Anthropic API (@anthropic-ai/sdk), used when ANTHROPIC_API_KEY is set
// (or --api is passed).

import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'

export class UsageLimitError extends Error {}

const LIMIT = /usage limit|hit your limit|limit reached|rate.?limit|quota|out of (extra )?usage|credit balance/i

const API_MODELS = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5' }

// Pulls the JSON object out of a reply (it may be wrapped in a ```json fence).
function parseJson(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error(`no JSON in reply: ${text.slice(0, 200)}`)
  return JSON.parse(text.slice(start, end + 1))
}

function runCli(bin, args, input, useShell) {
  return new Promise((resolve, reject) => {
    const child = spawn(useShell ? `"${bin}"` : bin, useShell ? args.map((a) => `"${a}"`) : args, {
      cwd: tmpdir(), // so no project CLAUDE.md is loaded
      shell: useShell,
      windowsHide: true,
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, out, err }))
    child.stdin.end(input)
  })
}

async function viaCli(prompt, model) {
  const bin = process.env.CLAUDE_BIN || 'claude'
  const args = ['-p', '--model', model, '--output-format', 'json', '--no-session-persistence', '--strict-mcp-config', '--tools', '']
  let res
  try {
    res = await runCli(bin, args, prompt, false)
  } catch (e) {
    // On Windows an npm-installed `claude` is a .cmd file, which needs a shell.
    if (process.platform !== 'win32' || !['ENOENT', 'EINVAL'].includes(e.code)) throw e
    res = await runCli(bin, args, prompt, true)
  }
  let reply
  try {
    reply = JSON.parse(res.out)
  } catch {
    const text = `${res.out}\n${res.err}`.trim()
    if (LIMIT.test(text)) throw new UsageLimitError(text.slice(0, 300))
    if (/not recognized|not found|ENOENT/i.test(text) || res.code === 9009)
      throw new Error('Could not run `claude`. Install Claude Code, or set CLAUDE_BIN to its path.')
    throw new Error(`claude -p failed (exit ${res.code}): ${text.slice(0, 300)}`)
  }
  if (reply.is_error) {
    if (LIMIT.test(reply.result || '') || reply.api_error_status === 429)
      throw new UsageLimitError(reply.result || 'usage limit')
    throw new Error(`claude -p error: ${String(reply.result).slice(0, 300)}`)
  }
  return { data: parseJson(reply.result), cost: reply.total_cost_usd ?? null }
}

async function viaApi(system, prompt, model) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic()
  const id = API_MODELS[model] || model
  // Sonnet/Opus 5.5 can decline a request on a safety false positive; server-side fallbacks
  // retry on another model instead of failing. Haiku has no server-side fallback.
  const fallback = id === 'claude-haiku-5-5' ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }
  try {
    const message = await client.beta.messages
      .stream({
        model: id,
        max_tokens: 64000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        // The word list is the same in every call, so it is cached.
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: prompt }],
        ...fallback,
      })
      .finalMessage()
    if (message.stop_reason === 'refusal') throw new Error('Claude declined this article')
    if (message.stop_reason === 'max_tokens') throw new Error('reply was cut off (max_tokens)')
    const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
    return { data: parseJson(text), cost: null }
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new UsageLimitError(e.message)
    throw e
  }
}

export const useApi = (flag) => flag || Boolean(process.env.ANTHROPIC_API_KEY)

// `system` is the stable part (instructions and word list), `prompt` the article.
export function askClaude({ system, prompt, model, api }) {
  return useApi(api) ? viaApi(system, prompt, model) : viaCli(`${system}\n\n---\n\n${prompt}`, model)
}
