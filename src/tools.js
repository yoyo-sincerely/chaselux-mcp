import { ChaseluxError } from './client.js'

export class ToolArgumentError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ToolArgumentError'
  }
}

const PRICE_NOTE =
  'Fields are passed through verbatim from the live ChaseLux model-plaza API; no units are converted or rounded. ' +
  'As verified in the site source, token prices are per-token USD base rates (the website shows per-1M-token prices as base × effective group rate_multiplier); ' +
  'group rate_multiplier, peak/image/video multipliers and long-context tiers apply on top. official_pricing is the reference price, billing_mode says whether a model is token-, image- or per-request-billed. ' +
  'The billing shown in your ChaseLux console is authoritative.'

const LIST_NOTE =
  'Compact index: pricing is omitted here on purpose. Call get_model_price for raw pricing fields. ' +
  'Group names, availability, rate multipliers and prices come from the live public model-plaza API and can change.'

const SETUP_SOURCE_NOTE =
  'Base URLs and snippets were checked on 2026-12-15 against the public beginner guide (https://chaselux.com/docs/beginner-guide) ' +
  'and the "Use Key" generator in the open-source sub2api web frontend. The console page may change; use the links as the source of truth.'

const BASE_URLS = {
  anthropic: 'https://chaselux.com',
  openai: 'https://chaselux.com/v1',
  gemini: 'https://chaselux.com',
  model_plaza_api: 'https://chaselux.com/api/v1/model-plaza',
}

const LINKS = {
  website: 'https://chaselux.com',
  model_plaza: 'https://chaselux.com/model-plaza',
  model_plaza_api: 'https://chaselux.com/api/v1/model-plaza',
  beginner_guide: 'https://chaselux.com/docs/beginner-guide',
  api_keys_console: 'https://chaselux.com/keys',
}

const SETUP_CLIENTS = {
  'claude-code': {
    client: 'Claude Code',
    protocol: 'Anthropic Messages API',
    base_url: BASE_URLS.anthropic,
    env: {
      ANTHROPIC_BASE_URL: 'https://chaselux.com',
      ANTHROPIC_AUTH_TOKEN: 'YOUR_CHASELUX_API_KEY',
    },
    optional_env: {
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    example_unix: [
      'export ANTHROPIC_BASE_URL="https://chaselux.com"',
      'export ANTHROPIC_AUTH_TOKEN="YOUR_CHASELUX_API_KEY"',
      'export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1',
    ].join('\n'),
    example_powershell: [
      '$env:ANTHROPIC_BASE_URL="https://chaselux.com"',
      '$env:ANTHROPIC_AUTH_TOKEN="YOUR_CHASELUX_API_KEY"',
      '$env:CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1"',
    ].join('\n'),
    settings_json_paths: ['~/.claude/settings.json', '%USERPROFILE%\\.claude\\settings.json'],
    settings_json_example: {
      $schema: 'https://json.schemastore.org/claude-code-settings.json',
      env: {
        ANTHROPIC_BASE_URL: 'https://chaselux.com',
        ANTHROPIC_AUTH_TOKEN: 'YOUR_CHASELUX_API_KEY',
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      },
    },
    notes: [
      'Create an API key in the ChaseLux console (login required): https://chaselux.com/keys',
      'Base URL is the site root; do not append /v1/messages by hand (the client adds it).',
      'Environment variables only affect the current terminal unless you save them to a profile or the settings.json file.',
      'The console "Use Key" dialog can generate the exact snippet with your key filled in.',
    ],
  },
  codex: {
    client: 'Codex',
    protocol: 'OpenAI Responses API',
    base_url: BASE_URLS.openai,
    env: {
      CHASELUX_API_KEY: 'YOUR_CHASELUX_API_KEY',
    },
    config_file: ['~/.codex/config.toml', '%USERPROFILE%\\.codex\\config.toml'],
    config_toml: [
      'model_provider = "chaselux"',
      'model = "gpt-6.3-astra"  # use any model ID from list_models supported by your group',
      '',
      '[model_providers.chaselux]',
      'name = "ChaseLux"',
      'base_url = "https://chaselux.com/v1"',
      'env_key = "CHASELUX_API_KEY"',
      'wire_api = "responses"',
      'requires_openai_auth = false',
    ].join('\n'),
    example_unix: 'export CHASELUX_API_KEY="YOUR_CHASELUX_API_KEY"',
    example_powershell: '$env:CHASELUX_API_KEY="YOUR_CHASELUX_API_KEY"',
    notes: [
      'Create an API key in the ChaseLux console (login required): https://chaselux.com/keys',
      'base_url is the /v1 endpoint for OpenAI/Codex according to the site\'s "Use Key" generator.',
      'Keep wire_api = "responses"; do not append /responses to base_url yourself.',
      'The model value must be a full model ID supported by the group behind your key; verify it with list_models.',
      'The console "Use Key" dialog can generate a config.toml with the key filled in; never commit real keys.',
    ],
  },
  'gemini-cli': {
    client: 'Gemini CLI',
    protocol: 'Gemini API',
    base_url: BASE_URLS.gemini,
    env: {
      GOOGLE_GEMINI_BASE_URL: 'https://chaselux.com',
      GEMINI_API_KEY: 'YOUR_CHASELUX_API_KEY',
      GEMINI_MODEL: 'gemini-4-neon',
    },
    example_unix: [
      'export GOOGLE_GEMINI_BASE_URL="https://chaselux.com"',
      'export GEMINI_API_KEY="YOUR_CHASELUX_API_KEY"',
      'export GEMINI_MODEL="gemini-4-neon"  # pick a model ID supported by your group',
    ].join('\n'),
    example_powershell: [
      '$env:GOOGLE_GEMINI_BASE_URL="https://chaselux.com"',
      '$env:GEMINI_API_KEY="YOUR_CHASELUX_API_KEY"',
      '$env:GEMINI_MODEL="gemini-4-neon"',
    ].join('\n'),
    notes: [
      'Create an API key in the ChaseLux console (login required): https://chaselux.com/keys',
      'GOOGLE_GEMINI_BASE_URL is the site root; the site\'s "Use Key" generator does not append /v1beta for Gemini CLI.',
      'GEMINI_MODEL must be a model ID supported by the group behind your key; verify it with list_models.',
      'The console "Use Key" dialog can generate the exact snippet with your key filled in.',
    ],
  },
  'openai-compatible': {
    client: 'OpenAI-compatible clients / SDKs',
    protocol: 'OpenAI Chat Completions API',
    base_url: BASE_URLS.openai,
    env: {
      OPENAI_BASE_URL: 'https://chaselux.com/v1',
      OPENAI_API_KEY: 'YOUR_CHASELUX_API_KEY',
    },
    example_curl:
      'curl https://chaselux.com/v1/chat/completions \\\n' +
      '  -H "Authorization: Bearer YOUR_CHASELUX_API_KEY" \\\n' +
      '  -H "Content-Type: application/json" \\\n' +
      '  -d \'{"model":"<model-id-from-list_models>","messages":[{"role":"user","content":"ping"}]}\'',
    notes: [
      'Create an API key in the ChaseLux console (login required): https://chaselux.com/keys',
      'Use the /v1 base URL for OpenAI-compatible clients; do not append /chat/completions to the base URL.',
      'Pick a model ID supported by your group; verify it with list_models.',
    ],
  },
}

const TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}

export const TOOLS = [
  {
    name: 'list_models',
    title: 'List ChaseLux public models',
    description:
      'List the model IDs currently published on the ChaseLux (追光API) public model plaza, with the groups and rate multipliers where each model is available. ' +
      'Reads the live https://chaselux.com/api/v1/model-plaza feed (briefly cached). This is a compact index without prices; call get_model_price for raw pricing fields. ' +
      'Optional platform and keyword filters are case-insensitive.',
    inputSchema: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          description:
            'Optional platform filter (case-insensitive), e.g. openai, anthropic, gemini, grok, deepseek, zhipu, kimi, minimax.',
        },
        keyword: {
          type: 'string',
          description: 'Optional case-insensitive substring matched against model names and group names.',
        },
      },
    },
    annotations: TOOL_ANNOTATIONS,
  },
  {
    name: 'get_model_price',
    title: 'Get ChaseLux model pricing',
    description:
      'Return the current public groups, rate multipliers and raw pricing fields for a model from the ChaseLux (追光API) model plaza. ' +
      'Pass a full model ID such as "claude-opus-5" or "gpt-6.3-astra"; matching is exact (case-insensitive) first, then substring. ' +
      'Pricing and official_pricing objects are returned verbatim from the live API with units unconverted; see README for how the site applies group multipliers.',
    inputSchema: {
      type: 'object',
      properties: {
        model: {
          type: 'string',
          description: 'Model ID to look up (case-insensitive; exact match preferred, otherwise substring).',
        },
        platform: {
          type: 'string',
          description: 'Optional platform filter (case-insensitive).',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description: 'Maximum number of group/model matches to return (default 20, max 100).',
        },
      },
      required: ['model'],
    },
    annotations: TOOL_ANNOTATIONS,
  },
  {
    name: 'get_setup_info',
    title: 'Get ChaseLux client setup info',
    description:
      'Return verified ChaseLux (追光API) API base URLs, documentation and pricing links, and minimal Claude Code / Codex / Gemini CLI / OpenAI-compatible setup snippets. ' +
      'Static information verified on 2026-12-15; it contains placeholders only and no secrets. Optional client filter returns just that client\'s section.',
    inputSchema: {
      type: 'object',
      properties: {
        client: {
          type: 'string',
          enum: ['claude-code', 'codex', 'gemini-cli', 'openai-compatible'],
          description: 'Optional client to return. Omit to return all clients.',
        },
      },
    },
    annotations: TOOL_ANNOTATIONS,
  },
]

function textResult(data) {
  return {
    content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }],
  }
}

function errorResult(message) {
  return { content: [{ type: 'text', text: message }], isError: true }
}

function optionalString(args, key) {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new ToolArgumentError(`Argument "${key}" must be a string.`)
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function groupPlatform(group) {
  return String(group?.platform ?? '').toLowerCase()
}

function modelName(model) {
  return String(model?.name ?? '')
}

function modelPlatform(model) {
  return String(model?.platform ?? '').toLowerCase()
}

function platformMatches(platform, group, model) {
  if (!platform) return true
  return groupPlatform(group) === platform || modelPlatform(model) === platform
}

async function listModels(client, args) {
  const platformRaw = optionalString(args, 'platform')
  const keywordRaw = optionalString(args, 'keyword')
  const platform = platformRaw?.toLowerCase()
  const keyword = keywordRaw?.toLowerCase()
  const plaza = await client.getPlaza()

  const groups = []
  const byModel = new Map()

  for (const group of plaza.groups) {
    if (!group || typeof group !== 'object') continue
    const groupName = String(group.name ?? '')
    const groupNameMatchesKeyword = !keyword || groupName.toLowerCase().includes(keyword)
    const names = []
    const seenInGroup = new Set()
    const rawModels = Array.isArray(group.models) ? group.models : []

    for (const model of rawModels) {
      if (!model || typeof model !== 'object') continue
      const name = modelName(model)
      if (!name) continue
      if (!platformMatches(platform, group, model)) continue
      const nameMatchesKeyword = !keyword || name.toLowerCase().includes(keyword)
      if (!nameMatchesKeyword && !groupNameMatchesKeyword) continue
      if (seenInGroup.has(name)) continue
      seenInGroup.add(name)
      names.push(name)

      let entry = byModel.get(name)
      if (!entry) {
        entry = { name, platforms: new Set(), groups: new Map() }
        byModel.set(name, entry)
      }
      const mp = String(model.platform ?? group.platform ?? '').toLowerCase()
      if (mp) entry.platforms.add(mp)
      entry.groups.set(String(group.id ?? groupName), {
        id: group.id,
        rate_multiplier: group.rate_multiplier,
      })
    }

    if (names.length === 0) continue
    groups.push({
      id: group.id,
      name: group.name,
      description: group.description,
      platform: group.platform,
      subscription_type: group.subscription_type,
      rate_multiplier: group.rate_multiplier,
      peak_rate_enabled: group.peak_rate_enabled,
      peak_rate_multiplier: group.peak_rate_multiplier,
      image_rate_independent: group.image_rate_independent,
      image_rate_multiplier: group.image_rate_multiplier,
      video_rate_independent: group.video_rate_independent,
      video_rate_multiplier: group.video_rate_multiplier,
      long_context_pricing_enabled: group.long_context_pricing_enabled,
      is_exclusive: group.is_exclusive,
      model_count: names.length,
      models: names,
    })
  }

  const models = [...byModel.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => ({
      name: entry.name,
      platforms: [...entry.platforms].sort(),
      groups: [...entry.groups.values()].sort((a, b) => Number(a.id) - Number(b.id)),
    }))

  return textResult({
    source: plaza.source,
    fetched_at: plaza.fetched_at,
    cached: plaza.cached,
    filters: { platform: platform ?? null, keyword: keyword ?? null },
    group_count: groups.length,
    model_count: models.length,
    note: LIST_NOTE,
    groups,
    models,
  })
}

async function getModelPrice(client, args) {
  const model = optionalString(args, 'model')
  if (!model) {
    throw new ToolArgumentError(
      'Argument "model" is required. Pass a full model ID, e.g. "claude-opus-5" or "gpt-6.3-astra". Call list_models first if you do not know the ID.',
    )
  }
  const platformRaw = optionalString(args, 'platform')
  const platform = platformRaw?.toLowerCase()
  let limit = 20
  if (args.limit !== undefined && args.limit !== null) {
    if (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 100) {
      throw new ToolArgumentError('Argument "limit" must be an integer between 1 and 100.')
    }
    limit = args.limit
  }

  const plaza = await client.getPlaza()
  const query = model.toLowerCase()
  const candidates = []

  for (const group of plaza.groups) {
    if (!group || typeof group !== 'object') continue
    for (const row of Array.isArray(group.models) ? group.models : []) {
      if (!row || typeof row !== 'object') continue
      const name = modelName(row)
      if (!name) continue
      if (!platformMatches(platform, group, row)) continue
      candidates.push({ group, model: row, name })
    }
  }

  const exact = candidates.filter((c) => c.name.toLowerCase() === query)
  const partial = exact.length > 0 ? [] : candidates.filter((c) => c.name.toLowerCase().includes(query))
  const chosen = exact.length > 0 ? exact : partial
  const match = exact.length > 0 ? 'exact' : partial.length > 0 ? 'partial' : 'none'

  chosen.sort((a, b) => {
    const rateA = Number(a.group.rate_multiplier ?? Number.POSITIVE_INFINITY)
    const rateB = Number(b.group.rate_multiplier ?? Number.POSITIVE_INFINITY)
    if (rateA !== rateB) return rateA - rateB
    const groupCmp = String(a.group.name ?? '').localeCompare(String(b.group.name ?? ''))
    if (groupCmp !== 0) return groupCmp
    return a.name.localeCompare(b.name)
  })

  const total = chosen.length
  const matches = chosen.slice(0, limit).map(({ group, model: rawModel }) => {
    const { models: _models, ...groupFields } = group
    return { group: groupFields, model: rawModel }
  })

  const result = {
    source: plaza.source,
    fetched_at: plaza.fetched_at,
    cached: plaza.cached,
    query: { model, platform: platform ?? null },
    match,
    total_matches: total,
    truncated: total > matches.length,
    note: PRICE_NOTE,
    matches,
  }
  if (total === 0) {
    result.message =
      `No public model matched "${model}"${platform ? ` on platform "${platform}"` : ''}. ` +
      'Call list_models to see the current public model IDs; some models are only available in non-public groups.'
  } else if (total > matches.length) {
    result.message = `Showing ${matches.length} of ${total} matched group/model rows; use a more specific model ID or raise limit (max 100).`
  }
  return textResult(result)
}

async function getSetupInfo(_client, args) {
  const clientId = optionalString(args, 'client')
  if (clientId !== undefined && !Object.prototype.hasOwnProperty.call(SETUP_CLIENTS, clientId)) {
    throw new ToolArgumentError(
      `Unknown client "${clientId}". Use one of: ${Object.keys(SETUP_CLIENTS).join(', ')}.`,
    )
  }
  const clients = clientId ? { [clientId]: SETUP_CLIENTS[clientId] } : SETUP_CLIENTS
  return textResult({
    product: 'ChaseLux 追光API',
    verified_on: '2026-12-15',
    base_urls: BASE_URLS,
    links: LINKS,
    clients,
    notes: [
      'This MCP server needs no API key and only reads public data.',
      'Never paste real API keys into shared configs, screenshots or repositories; placeholders here are intentional.',
      SETUP_SOURCE_NOTE,
    ],
  })
}

const HANDLERS = {
  list_models: listModels,
  get_model_price: getModelPrice,
  get_setup_info: getSetupInfo,
}

export async function callTool(client, name, args) {
  const handler = HANDLERS[name]
  if (!handler) return errorResult(`Unknown tool "${name}". Available tools: ${Object.keys(HANDLERS).join(', ')}.`)
  const safeArgs = args && typeof args === 'object' && !Array.isArray(args) ? args : {}
  try {
    return await handler(client, safeArgs)
  } catch (error) {
    if (error instanceof ChaseluxError || error instanceof ToolArgumentError) {
      return errorResult(error.message)
    }
    throw error
  }
}
