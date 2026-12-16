import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SERVER_PATH = path.join(PACKAGE_DIR, 'src', 'server.js')
const pkg = JSON.parse(readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8'))

// ---------------------------------------------------------------------------
// Mock model-plaza fixture (shape copied from a real 2026-12-15 response).
// ---------------------------------------------------------------------------
const tokenPricing = (input, output, extra = {}) => ({
  billing_mode: 'token',
  input_price: input,
  output_price: output,
  cache_write_price: null,
  cache_write_1h_price: null,
  cache_write_12h_price: null,
  cache_read_price: null,
  image_input_price: null,
  image_output_price: null,
  per_request_price: null,
  intervals: [],
  ...extra,
})

const groupBase = {
  description: '',
  subscription_type: 'standard',
  peak_rate_enabled: false,
  peak_start: '',
  peak_end: '',
  peak_rate_multiplier: 1,
  is_exclusive: false,
  image_rate_independent: false,
  image_rate_multiplier: 1,
  video_rate_independent: false,
  video_rate_multiplier: 1,
  long_context_pricing_enabled: true,
}

const FIXTURE = {
  code: 0,
  message: 'success',
  data: {
    description: 'mock plaza',
    groups: [
      {
        id: 18,
        name: 'GPT | 福利丨0.1x',
        ...groupBase,
        platform: 'openai',
        rate_multiplier: 0.1,
        models: [
          {
            name: 'gpt-6.3-astra',
            platform: 'openai',
            pricing: tokenPricing(0.000005, 0.00003, {
              intervals: [
                { min_tokens: 0, max_tokens: 272000, tier_label: '≤272K', input_price: 0.000005, output_price: 0.00003 },
                { min_tokens: 272000, max_tokens: null, tier_label: '>272K', input_price: 0.00001, output_price: 0.000045 },
              ],
            }),
            official_pricing: { input_price: 0.000005, output_price: 0.00003 },
            long_context_basis: 'whole_request',
          },
          {
            name: 'gpt-image-2',
            platform: 'openai',
            pricing: {
              billing_mode: 'image',
              input_price: null,
              output_price: null,
              image_input_price: null,
              image_output_price: null,
              per_request_price: 0.04,
              intervals: [
                { min_tokens: null, max_tokens: null, tier_label: '1K', per_request_price: 0.02 },
                { min_tokens: null, max_tokens: null, tier_label: '4K', per_request_price: 0.04 },
              ],
            },
            official_pricing: null,
          },
        ],
      },
      {
        id: 33,
        name: 'Claude-Kiro丨0.12x',
        ...groupBase,
        platform: 'anthropic',
        rate_multiplier: 0.12,
        models: [
          {
            name: 'claude-opus-5',
            platform: 'anthropic',
            pricing: tokenPricing(0.000005, 0.000025, { cache_read_price: 5e-7 }),
            official_pricing: { input_price: 0.000005, output_price: 0.000025, cache_read_price: 5e-7 },
          },
          {
            name: 'claude-sonnet-5',
            platform: 'anthropic',
            pricing: tokenPricing(0.000003, 0.000015),
            official_pricing: { input_price: 0.000003, output_price: 0.000015 },
          },
        ],
      },
      {
        id: 44,
        name: 'Claude-code丨1.12x',
        ...groupBase,
        platform: 'anthropic',
        rate_multiplier: 1.12,
        models: [
          {
            name: 'claude-opus-5',
            platform: 'anthropic',
            pricing: tokenPricing(0.000005, 0.000025, { cache_read_price: 5e-7 }),
            official_pricing: { input_price: 0.000005, output_price: 0.000025, cache_read_price: 5e-7 },
          },
          {
            name: 'claude-sonnet-5',
            platform: 'anthropic',
            pricing: tokenPricing(0.000003, 0.000015),
            official_pricing: { input_price: 0.000003, output_price: 0.000015 },
          },
        ],
      },
      {
        id: 29,
        name: '国模-稳定丨0.78x',
        ...groupBase,
        platform: 'openai',
        rate_multiplier: 0.78,
        models: [
          {
            name: 'glm-5.3',
            platform: 'zhipu',
            pricing: tokenPricing(0.0000006, 0.0000022),
            official_pricing: { input_price: 0.0000006, output_price: 0.0000022 },
          },
          {
            name: 'kimi-k3-pro',
            platform: 'kimi',
            pricing: tokenPricing(0.0000006, 0.0000025),
            official_pricing: { input_price: 0.0000006, output_price: 0.0000025 },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Mock HTTP server: route prefix selects behaviour.
// ---------------------------------------------------------------------------
const requests = []
let mockServer
let mockBase

function startMockServer() {
  return new Promise((resolve) => {
    mockServer = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1')
      const route = url.pathname.split('/')[1] || ''
      requests.push({ route, path: url.pathname, method: req.method, headers: req.headers })

      const sendJson = (status, body) => {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(body))
      }

      if (!url.pathname.endsWith('/api/v1/model-plaza')) {
        sendJson(404, { code: 404, message: 'not found' })
        return
      }

      switch (route) {
        case 'ok':
        case 'cache':
        case 'cacheoff':
          sendJson(200, FIXTURE)
          return
        case 'slow':
          setTimeout(() => {
            if (!res.writableEnded && !res.destroyed) sendJson(200, FIXTURE)
          }, 1500)
          return
        case 'badjson':
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          res.end('<!doctype html><html><body>upstream error page</body></html>')
          return
        case 'err':
          res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
          res.end('upstream failure')
          return
        case 'shape':
          sendJson(200, { code: 0, message: 'success', data: {} })
          return
        case 'apicode':
          sendJson(200, { code: 1001, message: 'model plaza disabled', data: {} })
          return
        case 'unauthorized':
          sendJson(401, { code: 401, message: 'auth required' })
          return
        default:
          sendJson(404, { code: 404, message: 'unknown route' })
      }
    })
    mockServer.listen(0, '127.0.0.1', () => {
      const { port } = mockServer.address()
      mockBase = `http://127.0.0.1:${port}`
      resolve()
    })
  })
}

function countRequests(route) {
  return requests.filter((r) => r.route === route).length
}

// ---------------------------------------------------------------------------
// Minimal stdio MCP test client.
// ---------------------------------------------------------------------------
class McpClient {
  constructor(env = {}) {
    const childEnv = { ...process.env }
    delete childEnv.CHASELUX_BASE_URL
    delete childEnv.CHASELUX_TIMEOUT_MS
    delete childEnv.CHASELUX_CACHE_TTL_MS
    Object.assign(childEnv, env)

    this.nextId = 1
    this.pending = new Map()
    this.inbox = []
    this.waiters = []
    this.stderr = ''
    this.stdoutBuffer = ''
    this.nonJsonStdout = []
    this.child = spawn(process.execPath, [SERVER_PATH], {
      cwd: PACKAGE_DIR,
      env: childEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    this.exited = new Promise((resolve) => {
      this.child.on('exit', (code, signal) => resolve({ code, signal }))
    })

    this.child.stdin.on('error', () => {})
    this.child.stdout.setEncoding('utf8')
    this.child.stderr.setEncoding('utf8')
    this.child.stderr.on('data', (chunk) => {
      this.stderr += chunk
    })
    this.child.stdout.on('data', (chunk) => {
      this.stdoutBuffer += chunk
      let newlineIndex
      while ((newlineIndex = this.stdoutBuffer.indexOf('\n')) >= 0) {
        const line = this.stdoutBuffer.slice(0, newlineIndex).trim()
        this.stdoutBuffer = this.stdoutBuffer.slice(newlineIndex + 1)
        if (!line) continue
        try {
          this.#onMessage(JSON.parse(line))
        } catch {
          this.nonJsonStdout.push(line)
        }
      }
    })
  }

  #onMessage(message) {
    if (message && !Array.isArray(message) && message.id !== undefined && message.id !== null && this.pending.has(message.id)) {
      const entry = this.pending.get(message.id)
      this.pending.delete(message.id)
      entry.resolve(message)
      return
    }
    for (const waiter of [...this.waiters]) {
      if (waiter.predicate(message)) {
        this.waiters = this.waiters.filter((w) => w !== waiter)
        waiter.resolve(message)
        return
      }
    }
    this.inbox.push(message)
  }

  waitFor(predicate, timeoutMs = 8000) {
    const existingIndex = this.inbox.findIndex(predicate)
    if (existingIndex >= 0) return Promise.resolve(this.inbox.splice(existingIndex, 1)[0])
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve: (message) => {
          clearTimeout(timer)
          resolve(message)
        },
      }
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter)
        reject(new Error(`Timed out waiting for MCP message. stderr=${this.stderr}`))
      }, timeoutMs)
      this.waiters.push(waiter)
    })
  }

  request(method, params, timeoutMs = 8000) {
    const id = this.nextId++
    const message = { jsonrpc: '2.0', id, method }
    if (params !== undefined) message.params = params
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Timed out waiting for response to ${method}. stderr=${this.stderr}`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: (response) => {
          clearTimeout(timer)
          resolve(response)
        },
      })
      this.child.stdin.write(`${JSON.stringify(message)}\n`)
    })
  }

  notify(method, params) {
    const message = { jsonrpc: '2.0', method }
    if (params !== undefined) message.params = params
    this.child.stdin.write(`${JSON.stringify(message)}\n`)
  }

  sendRaw(text) {
    this.child.stdin.write(`${text}\n`)
  }

  async close() {
    this.child.stdin.end()
    const result = await Promise.race([
      this.exited,
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 3000)),
    ])
    if (result === 'timeout') {
      this.child.kill()
      await this.exited
    }
  }
}

async function connect(baseUrl, extraEnv = {}) {
  const mcp = new McpClient({ CHASELUX_BASE_URL: baseUrl, ...extraEnv })
  const init = await mcp.request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'chaselux-mcp-test', version: '1.0.0' },
  })
  assert.equal(init.error, undefined, `initialize failed: ${JSON.stringify(init.error)}`)
  mcp.notify('notifications/initialized')
  return mcp
}

async function callTool(mcp, name, args) {
  const response = await mcp.request('tools/call', { name, arguments: args })
  assert.equal(response.error, undefined, `tools/call ${name} returned a protocol error: ${JSON.stringify(response.error)}`)
  return response.result
}

function parseToolJson(result) {
  assert.equal(result.isError, undefined, `tool returned an error: ${JSON.stringify(result)}`)
  assert.equal(result.content[0].type, 'text')
  return JSON.parse(result.content[0].text)
}

before(async () => {
  await startMockServer()
})

after(async () => {
  mockServer.closeAllConnections?.()
  await new Promise((resolve) => mockServer.close(resolve))
})

// ---------------------------------------------------------------------------
// Protocol
// ---------------------------------------------------------------------------
test('initialize, notifications/initialized and tools/list follow MCP JSON-RPC', async () => {
  const mcp = await connect(`${mockBase}/ok`)
  try {
    const init = await mcp.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    })
    assert.equal(init.jsonrpc, '2.0')
    assert.equal(init.result.protocolVersion, '2024-11-05')
    assert.equal(init.result.serverInfo.name, 'chaselux-mcp')
    assert.equal(init.result.serverInfo.version, pkg.version)
    assert.deepEqual(init.result.capabilities, { tools: { listChanged: false } })
    assert.match(init.result.instructions, /Read-only tools/)

    const fallback = await mcp.request('initialize', { protocolVersion: 'not-a-date' })
    assert.equal(fallback.result.protocolVersion, '2025-06-18')

    const list = await mcp.request('tools/list', {})
    assert.deepEqual(
      list.result.tools.map((tool) => tool.name),
      ['list_models', 'get_model_price', 'get_setup_info'],
    )
    for (const tool of list.result.tools) {
      assert.equal(tool.inputSchema.type, 'object')
      assert.equal(tool.annotations.readOnlyHint, true)
      assert.equal(tool.annotations.destructiveHint, false)
      assert.ok(tool.description.length > 20)
    }

    await new Promise((resolve) => setTimeout(resolve, 100))
    const ping = await mcp.request('ping')
    assert.deepEqual(ping.result, {})
    // notifications/initialized must not produce any response.
    assert.equal(mcp.inbox.length, 0)
    assert.equal(mcp.nonJsonStdout.length, 0)
  } finally {
    await mcp.close()
  }
})

test('JSON-RPC and tools/call error semantics', async () => {
  const mcp = await connect(`${mockBase}/ok`)
  try {
    const unknownMethod = await mcp.request('does/not/exist')
    assert.equal(unknownMethod.error.code, -32601)

    const unknownTool = await mcp.request('tools/call', { name: 'not_a_tool', arguments: {} })
    assert.equal(unknownTool.error.code, -32602)

    const missingName = await mcp.request('tools/call', {})
    assert.equal(missingName.error.code, -32602)

    const badArgs = await mcp.request('tools/call', { name: 'list_models', arguments: [] })
    assert.equal(badArgs.error.code, -32602)

    mcp.sendRaw('{"jsonrpc":"2.0","id":1')
    const parseError = await mcp.waitFor((m) => m && m.error && m.error.code === -32700)
    assert.equal(parseError.id, null)

    mcp.sendRaw('{"jsonrpc":"2.0","id":9001}')
    const invalidRequest = await mcp.waitFor((m) => m && m.id === 9001)
    assert.equal(invalidRequest.error.code, -32600)

    const batchIdA = 9002
    const batchIdB = 9003
    mcp.sendRaw(
      JSON.stringify([
        { jsonrpc: '2.0', id: batchIdA, method: 'ping' },
        { jsonrpc: '2.0', id: batchIdB, method: 'tools/list' },
      ]),
    )
    const batch = await mcp.waitFor(
      (m) => Array.isArray(m) && m.some((r) => r.id === batchIdA) && m.some((r) => r.id === batchIdB),
    )
    assert.equal(batch.length, 2)
    assert.equal(batch.find((r) => r.id === batchIdA).result && typeof batch.find((r) => r.id === batchIdA).result, 'object')
    assert.equal(batch.find((r) => r.id === batchIdB).result.tools.length, 3)
  } finally {
    await mcp.close()
  }
})

// ---------------------------------------------------------------------------
// list_models
// ---------------------------------------------------------------------------
test('list_models returns a compact index and supports platform/keyword filters', async () => {
  const mcp = await connect(`${mockBase}/ok`)
  try {
    const all = parseToolJson(await callTool(mcp, 'list_models', {}))
    assert.equal(all.group_count, 4)
    assert.equal(all.model_count, 6)
    assert.equal(all.filters.platform, null)
    assert.equal(all.filters.keyword, null)
    assert.equal(all.groups.length, 4)
    assert.equal(all.models.length, 6)

    // Compact: no pricing payloads in list_models output.
    const raw = JSON.stringify(all)
    assert.equal(raw.includes('input_price'), false)
    assert.equal(raw.includes('billing_mode'), false)

    const opus = all.models.find((m) => m.name === 'claude-opus-5')
    assert.deepEqual(opus.platforms, ['anthropic'])
    assert.deepEqual(
      opus.groups.map((g) => g.id),
      [33, 44],
    )
    assert.deepEqual(
      opus.groups.map((g) => g.rate_multiplier),
      [0.12, 1.12],
    )
    const claudeGroups = all.groups.filter((g) => g.platform === 'anthropic')
    assert.deepEqual(
      claudeGroups.map((g) => g.rate_multiplier),
      [0.12, 1.12],
    )

    // platform filter matches model.platform even when group.platform differs.
    const zhipu = parseToolJson(await callTool(mcp, 'list_models', { platform: 'ZHIPU' }))
    assert.equal(zhipu.group_count, 1)
    assert.equal(zhipu.model_count, 1)
    assert.deepEqual(zhipu.models.map((m) => m.name), ['glm-5.3'])

    const anthropic = parseToolJson(await callTool(mcp, 'list_models', { platform: 'anthropic' }))
    assert.equal(anthropic.group_count, 2)
    assert.deepEqual(anthropic.models.map((m) => m.name), ['claude-opus-5', 'claude-sonnet-5'])

    const opusKeyword = parseToolJson(await callTool(mcp, 'list_models', { keyword: 'OPUS' }))
    assert.equal(opusKeyword.group_count, 2)
    assert.equal(opusKeyword.model_count, 1)
    assert.deepEqual(opusKeyword.groups.map((g) => g.models), [['claude-opus-5'], ['claude-opus-5']])

    // keyword also matches group names (国模), returning that group's models.
    const groupKeyword = parseToolJson(await callTool(mcp, 'list_models', { keyword: '国模' }))
    assert.equal(groupKeyword.group_count, 1)
    assert.deepEqual(groupKeyword.models.map((m) => m.name).sort(), ['glm-5.3', 'kimi-k3-pro'])

    const none = parseToolJson(await callTool(mcp, 'list_models', { keyword: 'no-such-model-xyz' }))
    assert.equal(none.group_count, 0)
    assert.equal(none.model_count, 0)
    assert.deepEqual(none.groups, [])
    assert.deepEqual(none.models, [])

    const badPlatform = await callTool(mcp, 'list_models', { platform: 123 })
    assert.equal(badPlatform.isError, true)
    assert.match(badPlatform.content[0].text, /must be a string/)
  } finally {
    await mcp.close()
  }
})

// ---------------------------------------------------------------------------
// get_model_price
// ---------------------------------------------------------------------------
test('get_model_price returns raw pricing fields for every matching group', async () => {
  const mcp = await connect(`${mockBase}/ok`)
  try {
    const exact = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' }))
    assert.equal(exact.match, 'exact')
    assert.equal(exact.total_matches, 2)
    assert.equal(exact.truncated, false)
    assert.match(exact.note, /passed through verbatim/)
    assert.deepEqual(
      exact.matches.map((m) => m.group.id),
      [33, 44],
    )
    assert.deepEqual(
      exact.matches.map((m) => m.group.rate_multiplier),
      [0.12, 1.12],
    )

    const fixtureGroup = FIXTURE.data.groups.find((g) => g.id === 33)
    const fixtureModel = fixtureGroup.models.find((m) => m.name === 'claude-opus-5')
    assert.deepEqual(exact.matches[0].model, fixtureModel)
    const { models: _ignored, ...fixtureGroupWithoutModels } = fixtureGroup
    assert.deepEqual(exact.matches[0].group, fixtureGroupWithoutModels)
    assert.equal('models' in exact.matches[0].group, false)

    // Case-insensitive exact match.
    const upper = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'CLAUDE-OPUS-5' }))
    assert.equal(upper.match, 'exact')
    assert.equal(upper.total_matches, 2)

    const partial = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'sonnet' }))
    assert.equal(partial.match, 'partial')
    assert.equal(partial.total_matches, 2)

    const limited = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'claude-opus-5', limit: 1 }))
    assert.equal(limited.matches.length, 1)
    assert.equal(limited.total_matches, 2)
    assert.equal(limited.truncated, true)
    assert.match(limited.message, /Showing 1 of 2/)

    const platformFiltered = parseToolJson(
      await callTool(mcp, 'get_model_price', { model: 'claude-opus-5', platform: 'anthropic' }),
    )
    assert.equal(platformFiltered.total_matches, 2)

    // Image-billed model keeps billing_mode and interval fields untouched.
    const image = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'gpt-image-2' }))
    assert.equal(image.match, 'exact')
    assert.equal(image.matches[0].model.pricing.billing_mode, 'image')
    assert.equal(image.matches[0].model.pricing.per_request_price, 0.04)
    assert.equal(image.matches[0].model.pricing.intervals.length, 2)
    assert.equal(image.matches[0].model.official_pricing, null)

    const astra = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'gpt-6.3-astra' }))
    assert.equal(astra.matches[0].model.pricing.input_price, 0.000005)
    assert.equal(astra.matches[0].model.pricing.intervals.length, 2)
    assert.equal(astra.matches[0].model.long_context_basis, 'whole_request')

    const missing = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'definitely-not-a-model' }))
    assert.equal(missing.match, 'none')
    assert.equal(missing.total_matches, 0)
    assert.deepEqual(missing.matches, [])
    assert.match(missing.message, /list_models/)

    const noArg = await callTool(mcp, 'get_model_price', {})
    assert.equal(noArg.isError, true)
    assert.match(noArg.content[0].text, /required/)

    const emptyArg = await callTool(mcp, 'get_model_price', { model: '   ' })
    assert.equal(emptyArg.isError, true)

    const badLimit = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5', limit: 0 })
    assert.equal(badLimit.isError, true)
    assert.match(badLimit.content[0].text, /limit/)
  } finally {
    await mcp.close()
  }
})

// ---------------------------------------------------------------------------
// get_setup_info (static, no network needed)
// ---------------------------------------------------------------------------
test('get_setup_info is static, contains no secrets, and supports a client filter', async () => {
  // Point at a closed port: this tool must not touch the network.
  const mcp = await connect('http://127.0.0.1:1')
  try {
    const all = parseToolJson(await callTool(mcp, 'get_setup_info', {}))
    assert.equal(all.base_urls.anthropic, 'https://chaselux.com')
    assert.equal(all.base_urls.openai, 'https://chaselux.com/v1')
    assert.equal(all.base_urls.gemini, 'https://chaselux.com')
    assert.equal(all.links.model_plaza, 'https://chaselux.com/model-plaza')
    assert.equal(all.links.model_plaza_api, 'https://chaselux.com/api/v1/model-plaza')
    assert.equal(all.links.beginner_guide, 'https://chaselux.com/docs/beginner-guide')
    assert.deepEqual(Object.keys(all.clients).sort(), [
      'claude-code',
      'codex',
      'gemini-cli',
      'openai-compatible',
    ])

    const serialized = JSON.stringify(all)
    assert.equal(serialized.includes('sk-'), false)
    assert.equal(serialized.includes('Bearer YOUR_CHASELUX_API_KEY'), true)
    assert.match(all.clients['claude-code'].example_unix, /export ANTHROPIC_BASE_URL="https:\/\/chaselux\.com"/)
    assert.match(all.clients.codex.config_toml, /base_url = "https:\/\/chaselux\.com\/v1"/)
    assert.match(all.clients.codex.config_toml, /wire_api = "responses"/)
    assert.match(all.clients['gemini-cli'].example_unix, /GOOGLE_GEMINI_BASE_URL="https:\/\/chaselux\.com"/)
    assert.equal(serialized.includes('YOUR_CHASELUX_API_KEY'), true)

    const codexOnly = parseToolJson(await callTool(mcp, 'get_setup_info', { client: 'codex' }))
    assert.deepEqual(Object.keys(codexOnly.clients), ['codex'])
    assert.match(codexOnly.clients.codex.config_toml, /responses/)

    const bad = await callTool(mcp, 'get_setup_info', { client: 'not-a-client' })
    assert.equal(bad.isError, true)
    assert.match(bad.content[0].text, /Unknown client/)
  } finally {
    await mcp.close()
  }
})

// ---------------------------------------------------------------------------
// Network failures, timeouts and cache
// ---------------------------------------------------------------------------
test('get_model_price reports HTTP, non-JSON, shape and timeout failures clearly', async () => {
  {
    const mcp = await connect(`${mockBase}/err`)
    try {
      const result = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' })
      assert.equal(result.isError, true)
      assert.match(result.content[0].text, /HTTP 500/)
      assert.match(result.content[0].text, /Retry later/)
    } finally {
      await mcp.close()
    }
  }
  {
    const mcp = await connect(`${mockBase}/unauthorized`)
    try {
      const result = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' })
      assert.equal(result.isError, true)
      assert.match(result.content[0].text, /HTTP 401/)
      assert.match(result.content[0].text, /does not send any API key/)
    } finally {
      await mcp.close()
    }
  }
  {
    const mcp = await connect(`${mockBase}/badjson`)
    try {
      const result = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' })
      assert.equal(result.isError, true)
      assert.match(result.content[0].text, /non-JSON response/)
    } finally {
      await mcp.close()
    }
  }
  {
    const mcp = await connect(`${mockBase}/shape`)
    try {
      const result = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' })
      assert.equal(result.isError, true)
      assert.match(result.content[0].text, /unexpected JSON shape/)
    } finally {
      await mcp.close()
    }
  }
  {
    const mcp = await connect(`${mockBase}/apicode`)
    try {
      const result = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' })
      assert.equal(result.isError, true)
      assert.match(result.content[0].text, /code 1001/)
    } finally {
      await mcp.close()
    }
  }
  {
    const mcp = await connect(`${mockBase}/slow`, { CHASELUX_TIMEOUT_MS: '200' })
    try {
      const started = Date.now()
      const result = await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' })
      const elapsed = Date.now() - started
      assert.equal(result.isError, true)
      assert.match(result.content[0].text, /timed out after 200 ms/)
      assert.ok(elapsed < 1400, `timeout took too long: ${elapsed} ms`)
      // The server must still be responsive after a timed-out request.
      const setup = parseToolJson(await callTool(mcp, 'get_setup_info', {}))
      assert.equal(setup.base_urls.openai, 'https://chaselux.com/v1')
    } finally {
      await mcp.close()
    }
  }
})

test('network errors are reported clearly and do not crash the server', async () => {
  const mcp = await connect('http://127.0.0.1:1')
  try {
    const result = await callTool(mcp, 'list_models', {})
    assert.equal(result.isError, true)
    assert.match(result.content[0].text, /Could not reach ChaseLux model-plaza/)
    assert.match(result.content[0].text, /CHASELUX_BASE_URL/)
    assert.equal(mcp.nonJsonStdout.length, 0)
    const ping = await mcp.request('ping')
    assert.deepEqual(ping.result, {})
  } finally {
    await mcp.close()
  }
})

test('tool calls cache the model-plaza response and never send auth headers', async () => {
  const route = 'cache'
  const before = countRequests(route)
  const mcp = await connect(`${mockBase}/${route}`, { CHASELUX_CACHE_TTL_MS: '60000' })
  try {
    const first = parseToolJson(await callTool(mcp, 'list_models', {}))
    assert.equal(first.cached, false)
    const second = parseToolJson(await callTool(mcp, 'get_model_price', { model: 'claude-opus-5' }))
    assert.equal(second.cached, true)
    assert.equal(second.fetched_at, first.fetched_at)
    assert.equal(countRequests(route) - before, 1)

    const logged = requests.filter((r) => r.route === route).at(-1)
    assert.equal(logged.method, 'GET')
    assert.equal(logged.path, `/${route}/api/v1/model-plaza`)
    assert.equal(logged.headers.authorization, undefined)
    assert.equal(logged.headers.cookie, undefined)
    assert.match(logged.headers.accept, /application\/json/)
    assert.match(logged.headers['user-agent'], /^chaselux-mcp\/0\.1\.0$/)
  } finally {
    await mcp.close()
  }

  const offBefore = countRequests('cacheoff')
  const noCache = await connect(`${mockBase}/cacheoff`, { CHASELUX_CACHE_TTL_MS: '0' })
  try {
    const first = parseToolJson(await callTool(noCache, 'list_models', {}))
    const second = parseToolJson(await callTool(noCache, 'list_models', {}))
    assert.equal(first.cached, false)
    assert.equal(second.cached, false)
    assert.equal(countRequests('cacheoff') - offBefore, 2)
  } finally {
    await noCache.close()
  }
})

test('invalid timeout env value falls back with a warning', async () => {
  const mcp = await connect(`${mockBase}/ok`, { CHASELUX_TIMEOUT_MS: 'not-a-number' })
  try {
    const result = parseToolJson(await callTool(mcp, 'list_models', {}))
    assert.equal(result.group_count, 4)
    assert.match(mcp.stderr, /CHASELUX_TIMEOUT_MS="not-a-number" is not an integer; using 10000/)
  } finally {
    await mcp.close()
  }
})
