#!/usr/bin/env node
/**
 * Live smoke test against https://chaselux.com (network required).
 *
 * Spawns the real stdio server, runs initialize / tools/list / tools/call for all
 * three tools through JSON-RPC, and prints a compact summary. Exits non-zero on
 * any protocol error, tool error, or unexpected shape.
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SERVER_PATH = path.join(PACKAGE_DIR, 'src', 'server.js')

const env = { ...process.env }
delete env.CHASELUX_BASE_URL
delete env.CHASELUX_TIMEOUT_MS
delete env.CHASELUX_CACHE_TTL_MS

function fail(message) {
  console.error(`LIVE SMOKE FAILED: ${message}`)
  process.exitCode = 1
}

async function main() {
  const child = spawn(process.execPath, [SERVER_PATH], {
    cwd: PACKAGE_DIR,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let stderr = ''
  let stdoutBuffer = ''
  let nextId = 1
  const pending = new Map()

  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk) => {
    stderr += chunk
  })
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk
    let newlineIndex
    while ((newlineIndex = stdoutBuffer.indexOf('\n')) >= 0) {
      const line = stdoutBuffer.slice(0, newlineIndex).trim()
      stdoutBuffer = stdoutBuffer.slice(newlineIndex + 1)
      if (!line) continue
      let message
      try {
        message = JSON.parse(line)
      } catch {
        console.error(`Unexpected non-JSON line on stdout: ${line.slice(0, 200)}`)
        continue
      }
      if (Array.isArray(message)) {
        for (const item of message) settle(item)
      } else {
        settle(message)
      }
    }
  })

  function settle(message) {
    if (message && message.id !== undefined && message.id !== null && pending.has(message.id)) {
      const resolve = pending.get(message.id)
      pending.delete(message.id)
      resolve(message)
    }
  }

  function request(method, params) {
    const id = nextId++
    const payload = { jsonrpc: '2.0', id, method }
    if (params !== undefined) payload.params = params
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`Timed out waiting for ${method}. stderr=${stderr}`))
      }, 20000)
      pending.set(id, (message) => {
        clearTimeout(timer)
        resolve(message)
      })
      child.stdin.write(`${JSON.stringify(payload)}\n`)
    })
  }

  function notify(method, params) {
    const payload = { jsonrpc: '2.0', method }
    if (params !== undefined) payload.params = params
    child.stdin.write(`${JSON.stringify(payload)}\n`)
  }

  async function callTool(name, args) {
    const response = await request('tools/call', { name, arguments: args })
    if (response.error) throw new Error(`${name} protocol error: ${JSON.stringify(response.error)}`)
    if (response.result.isError) throw new Error(`${name} tool error: ${response.result.content?.[0]?.text}`)
    return JSON.parse(response.result.content[0].text)
  }

  try {
    const init = await request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'chaselux-mcp-live-smoke', version: '1.0.0' },
    })
    if (init.error) throw new Error(`initialize error: ${JSON.stringify(init.error)}`)
    notify('notifications/initialized')
    console.log(`initialize ok: protocolVersion=${init.result.protocolVersion} server=${init.result.serverInfo.name}@${init.result.serverInfo.version}`)

    const list = await request('tools/list', {})
    if (list.error) throw new Error(`tools/list error: ${JSON.stringify(list.error)}`)
    console.log(`tools/list ok: ${list.result.tools.map((t) => t.name).join(', ')}`)

    const all = await callTool('list_models', {})
    console.log(
      `list_models ok: groups=${all.group_count} models=${all.model_count} source=${all.source} fetched_at=${all.fetched_at} cached=${all.cached}`,
    )
    console.log(`list_models sample models: ${all.models.slice(0, 6).map((m) => m.name).join(', ')} ...`)

    const filtered = await callTool('list_models', { platform: 'anthropic', keyword: 'opus' })
    console.log(
      `list_models filter ok: platform=anthropic keyword=opus groups=${filtered.group_count} models=${filtered.models.map((m) => m.name).join(', ')}`,
    )

    const price = await callTool('get_model_price', { model: 'claude-opus-5' })
    if (price.match !== 'exact' || price.matches.length === 0) {
      throw new Error(`get_model_price(claude-opus-5) unexpected result: match=${price.match}`)
    }
    const first = price.matches[0]
    console.log(
      `get_model_price ok: model=${price.query.model} match=${price.match} total_matches=${price.total_matches} cheapest_group="${first.group.name}" rate_multiplier=${first.group.rate_multiplier} billing_mode=${first.model.pricing?.billing_mode}`,
    )
    console.log(
      `get_model_price raw sample: input_price=${first.model.pricing?.input_price} output_price=${first.model.pricing?.output_price} official_input=${first.model.official_pricing?.input_price}`,
    )

    const image = await callTool('get_model_price', { model: 'gpt-image-2' })
    console.log(
      `get_model_price image ok: match=${image.match} matches=${image.total_matches} billing_mode=${image.matches[0]?.model?.pricing?.billing_mode}`,
    )

    const missing = await callTool('get_model_price', { model: 'definitely-not-a-model-xyz' })
    console.log(`get_model_price not-found ok: match=${missing.match} message=${String(missing.message).slice(0, 80)}...`)

    const setup = await callTool('get_setup_info', { client: 'claude-code' })
    console.log(
      `get_setup_info ok: base_url=${setup.clients['claude-code'].base_url} docs=${setup.links.beginner_guide} plaza=${setup.links.model_plaza}`,
    )
    console.log('LIVE SMOKE PASSED')
  } finally {
    child.stdin.end()
    await new Promise((resolve) => setTimeout(resolve, 100))
    if (child.exitCode === null) child.kill()
  }
}

main().catch((error) => {
  fail(error?.stack || error?.message || String(error))
})
