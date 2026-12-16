#!/usr/bin/env node
/**
 * chaselux-mcp — minimal read-only MCP server over stdio (newline-delimited JSON-RPC 2.0).
 *
 * Runtime properties:
 * - No npm dependencies.
 * - No API keys, no account access, no filesystem writes, no child processes.
 * - One outbound HTTP GET to the public model-plaza endpoint, only when a data tool is called.
 * - stdout carries JSON-RPC messages only; diagnostics go to stderr.
 */
import { createInterface } from 'node:readline'
import { ChaseluxClient, normalizeBaseUrl, parseBoundedInt } from './client.js'
import { TOOLS, callTool } from './tools.js'

const SERVER_NAME = 'chaselux-mcp'
const SERVER_VERSION = '0.1.0'
const FALLBACK_PROTOCOL_VERSION = '2025-06-18'
const DEFAULT_BASE_URL = 'https://chaselux.com'
const DEFAULT_TIMEOUT_MS = 10000
const DEFAULT_CACHE_TTL_MS = 30000

const INSTRUCTIONS =
  'Read-only tools for ChaseLux (追光API) public data: list public models, look up live public pricing, and get Claude Code / Codex / Gemini setup info. ' +
  'No API key is needed and no account, balance or usage data is accessed. Pricing comes from https://chaselux.com/api/v1/model-plaza and may change; check the website for the authoritative price.'

function log(...parts) {
  const text = parts
    .map((part) => {
      if (typeof part === 'string') return part
      if (part instanceof Error) return part.stack || part.message
      try {
        return JSON.stringify(part)
      } catch {
        return String(part)
      }
    })
    .join(' ')
  process.stderr.write(`[${SERVER_NAME}] ${text}\n`)
}

let client
try {
  const baseUrl = normalizeBaseUrl(process.env.CHASELUX_BASE_URL ?? DEFAULT_BASE_URL)
  const timeout = parseBoundedInt(process.env.CHASELUX_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, {
    min: 100,
    max: 60000,
    name: 'CHASELUX_TIMEOUT_MS',
  })
  const ttl = parseBoundedInt(process.env.CHASELUX_CACHE_TTL_MS, DEFAULT_CACHE_TTL_MS, {
    min: 0,
    max: 3600000,
    name: 'CHASELUX_CACHE_TTL_MS',
  })
  if (timeout.warning) log(timeout.warning)
  if (ttl.warning) log(ttl.warning)
  client = new ChaseluxClient({
    baseUrl,
    timeoutMs: timeout.value,
    cacheTtlMs: ttl.value,
    userAgent: `${SERVER_NAME}/${SERVER_VERSION}`,
  })
} catch (error) {
  log(`Configuration error: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result }
}

function rpcError(id, code, message, data) {
  const error = { code, message }
  if (data !== undefined) error.data = data
  return { jsonrpc: '2.0', id: id === undefined ? null : id, error }
}

function send(message) {
  try {
    process.stdout.write(`${JSON.stringify(message)}\n`)
  } catch (error) {
    log('Failed to write a JSON-RPC response:', error)
  }
}

function negotiateProtocolVersion(requested) {
  if (typeof requested === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(requested)) return requested
  return FALLBACK_PROTOCOL_VERSION
}

async function handleMessage(message) {
  if (message === null || typeof message !== 'object' || Array.isArray(message)) {
    return rpcError(null, -32600, 'Invalid Request: expected a JSON-RPC 2.0 message object')
  }
  const hasId = Object.prototype.hasOwnProperty.call(message, 'id')
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    // A client response (result/error) sent without an id is not a request; ignore it.
    if (!hasId && ('result' in message || 'error' in message)) return undefined
    return rpcError(hasId ? message.id : null, -32600, 'Invalid Request: expected {"jsonrpc":"2.0","id":...,"method":"..."}')
  }

  const method = message.method
  const params = message.params

  // Notifications (no id) never receive a response, including notifications/initialized.
  if (!hasId) {
    if (method !== 'notifications/initialized' && !method.startsWith('notifications/')) {
      log(`Ignoring notification without id: ${method}`)
    }
    return undefined
  }

  const id = message.id
  try {
    switch (method) {
      case 'initialize': {
        const requested = params && typeof params === 'object' ? params.protocolVersion : undefined
        return rpcResult(id, {
          protocolVersion: negotiateProtocolVersion(requested),
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
          instructions: INSTRUCTIONS,
        })
      }
      case 'ping':
        return rpcResult(id, {})
      case 'tools/list':
        return rpcResult(id, { tools: TOOLS })
      case 'tools/call': {
        if (!params || typeof params !== 'object' || Array.isArray(params) || typeof params.name !== 'string') {
          return rpcError(id, -32602, 'Invalid params: tools/call requires { name: string, arguments?: object }')
        }
        if (!TOOLS.some((tool) => tool.name === params.name)) {
          return rpcError(id, -32602, `Unknown tool: ${params.name}`)
        }
        const args = params.arguments ?? {}
        if (args === null || typeof args !== 'object' || Array.isArray(args)) {
          return rpcError(id, -32602, 'Invalid params: "arguments" must be an object when present')
        }
        try {
          const result = await callTool(client, params.name, args)
          return rpcResult(id, result)
        } catch (error) {
          log(`Unexpected error in tool ${params.name}:`, error)
          return rpcResult(id, {
            content: [
              {
                type: 'text',
                text: `Unexpected internal error while running "${params.name}". No data was changed. Retry; if it keeps failing, report it with the server logs.`,
              },
            ],
            isError: true,
          })
        }
      }
      default:
        return rpcError(id, -32601, `Method not found: ${method}`)
    }
  } catch (error) {
    log(`Unhandled error for method ${method}:`, error)
    return rpcError(id, -32603, 'Internal error')
  }
}

async function handleLine(line) {
  const trimmed = line.trim()
  if (!trimmed) return

  let payload
  try {
    payload = JSON.parse(trimmed)
  } catch (error) {
    send(rpcError(null, -32700, 'Parse error: invalid JSON', { detail: String(error?.message ?? error) }))
    return
  }

  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      send(rpcError(null, -32600, 'Invalid Request: empty JSON-RPC batch'))
      return
    }
    const responses = []
    for (const item of payload) {
      const response = await handleMessage(item)
      if (response !== undefined) responses.push(response)
    }
    if (responses.length > 0) send(responses)
    return
  }

  const response = await handleMessage(payload)
  if (response !== undefined) send(response)
}

process.stdout.on('error', (error) => {
  if (error && error.code === 'EPIPE') process.exit(0)
  log('stdout error:', error)
})
process.on('uncaughtException', (error) => {
  log('Uncaught exception:', error)
  process.exitCode = 1
})
process.on('unhandledRejection', (error) => {
  log('Unhandled rejection:', error)
  process.exitCode = 1
})

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
input.on('line', (line) => {
  handleLine(line).catch((error) => {
    log('Failed to handle stdin line:', error)
    send(rpcError(null, -32603, 'Internal error while handling request'))
  })
})
input.on('close', () => {
  log('stdin closed; exiting')
})
input.on('error', (error) => {
  log('stdin error:', error)
})
