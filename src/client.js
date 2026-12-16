/**
 * Tiny read-only HTTP client for the public ChaseLux model-plaza feed.
 *
 * Design constraints:
 * - No API key, no cookies, no auth header.
 * - Only a GET to `${baseUrl}/api/v1/model-plaza`.
 * - No filesystem writes and no child processes.
 * - A short in-memory TTL cache (default 30 s) so repeated tool calls do not spam the site.
 */

export class ChaseluxError extends Error {
  constructor(message, { code = 'CHASELUX_ERROR', status = null, cause } = {}) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'ChaseluxError'
    this.code = code
    this.status = status
  }
}

/** Validate and normalize the base URL. Throws a plain Error for bad config. */
export function normalizeBaseUrl(input) {
  const raw = typeof input === 'string' ? input.trim() : ''
  if (!raw) throw new Error('CHASELUX_BASE_URL is empty; expected an absolute http(s) URL such as https://chaselux.com')
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`Invalid CHASELUX_BASE_URL "${raw}": expected an absolute http(s) URL such as https://chaselux.com`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Invalid CHASELUX_BASE_URL "${raw}": only http:// and https:// are supported`)
  }
  if (url.username || url.password) {
    throw new Error('Invalid CHASELUX_BASE_URL: do not put credentials in the URL; this server needs no API key')
  }
  if (url.search || url.hash) {
    throw new Error('Invalid CHASELUX_BASE_URL: it must not contain a query string or fragment')
  }
  return url.href.replace(/\/+$/, '')
}

/**
 * Parse an integer environment setting within [min, max].
 * Returns { value, warning } — invalid values fall back to the default and produce a warning.
 */
export function parseBoundedInt(raw, fallback, { min, max, name }) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return { value: fallback }
  const text = String(raw).trim()
  if (!/^-?\d+$/.test(text)) {
    return { value: fallback, warning: `${name}="${text}" is not an integer; using ${fallback}` }
  }
  const parsed = Number(text)
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return { value: fallback, warning: `${name}=${text} is outside ${min}..${max}; using ${fallback}` }
  }
  return { value: parsed }
}

export class ChaseluxClient {
  constructor({ baseUrl, timeoutMs = 10000, cacheTtlMs = 30000, userAgent = 'chaselux-mcp' }) {
    this.baseUrl = baseUrl
    this.plazaUrl = `${baseUrl.replace(/\/+$/, '')}/api/v1/model-plaza`
    this.timeoutMs = timeoutMs
    this.cacheTtlMs = cacheTtlMs
    this.userAgent = userAgent
    this.cache = null
    this.inflight = null
  }

  /**
   * Fetch the public model plaza. Resolves to:
   *   { source, fetched_at, cached, description, groups }
   * The raw group/model objects are passed through untouched.
   */
  async getPlaza() {
    const now = Date.now()
    if (this.cache && this.cacheTtlMs > 0 && now - this.cache.fetchedAtMs < this.cacheTtlMs) {
      return {
        source: this.plazaUrl,
        fetched_at: this.cache.fetchedAt,
        cached: true,
        description: this.cache.description,
        groups: this.cache.groups,
      }
    }
    if (this.inflight) return this.inflight

    let promise
    promise = this.#fetchPlaza()
      .then((data) => {
        const fetchedAt = new Date().toISOString()
        this.cache = {
          fetchedAt,
          fetchedAtMs: Date.now(),
          description: data.description,
          groups: data.groups,
        }
        return {
          source: this.plazaUrl,
          fetched_at: fetchedAt,
          cached: false,
          description: data.description,
          groups: data.groups,
        }
      })
      .finally(() => {
        if (this.inflight === promise) this.inflight = null
      })
    this.inflight = promise
    return promise
  }

  async #fetchPlaza() {
    const signal = AbortSignal.timeout(this.timeoutMs)
    let response
    try {
      response = await fetch(this.plazaUrl, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          'user-agent': this.userAgent,
        },
        redirect: 'follow',
        signal,
      })
    } catch (error) {
      throw this.#describeFetchFailure(error)
    }

    let text
    try {
      text = await response.text()
    } catch (error) {
      throw this.#describeFetchFailure(error, response.status)
    }

    if (!response.ok) {
      const hint =
        response.status === 404
          ? ' The public model-plaza may be disabled, or CHASELUX_BASE_URL may point at the wrong host.'
          : response.status === 401 || response.status === 403
            ? ' The model-plaza endpoint asked for authentication; this server does not send any API key.'
            : ''
      throw new ChaseluxError(
        `ChaseLux model-plaza returned HTTP ${response.status} (${this.plazaUrl}).${hint} Retry later or check https://chaselux.com/model-plaza.`,
        { code: 'HTTP_ERROR', status: response.status },
      )
    }

    let json
    try {
      json = JSON.parse(text)
    } catch {
      throw new ChaseluxError(
        `ChaseLux model-plaza returned a non-JSON response (HTTP ${response.status}, ${text.length} characters). The site may be behind a proxy or showing an HTML error page. Check CHASELUX_BASE_URL (${this.baseUrl}) and retry.`,
        { code: 'INVALID_JSON', status: response.status },
      )
    }

    if (json !== null && typeof json === 'object' && json.code !== undefined && json.code !== 0) {
      const details = String(json.message ?? '').slice(0, 200)
      throw new ChaseluxError(
        `ChaseLux model-plaza returned code ${String(json.code)}${details ? `: ${details}` : ''}. Retry later or open https://chaselux.com/model-plaza.`,
        { code: 'API_ERROR' },
      )
    }
    if (json === null || typeof json !== 'object' || !Array.isArray(json?.data?.groups)) {
      throw new ChaseluxError(
        'ChaseLux model-plaza returned an unexpected JSON shape: expected { code: 0, data: { groups: [...] } }. Nothing was modified; retry later or open https://chaselux.com/model-plaza.',
        { code: 'UNEXPECTED_SHAPE' },
      )
    }

    return {
      description: typeof json.data.description === 'string' ? json.data.description : '',
      groups: json.data.groups,
    }
  }

  #describeFetchFailure(error, status = null) {
    const timedOut =
      error?.name === 'TimeoutError' || error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
    if (timedOut) {
      return new ChaseluxError(
        `ChaseLux model-plaza request timed out after ${this.timeoutMs} ms (${this.plazaUrl}). Check your network/proxy, retry, or raise CHASELUX_TIMEOUT_MS (100-60000).`,
        { code: 'TIMEOUT', status },
      )
    }
    const cause = error?.cause
    const detailParts = []
    if (error?.name) detailParts.push(error.name)
    if (error?.message) detailParts.push(error.message)
    if (cause?.code) detailParts.push(String(cause.code))
    if (cause?.message) detailParts.push(String(cause.message))
    const detail = [...new Set(detailParts)].join(': ') || 'unknown network error'
    return new ChaseluxError(
      `Could not reach ChaseLux model-plaza at ${this.plazaUrl} (${detail}). Check your network connection or proxy (or CHASELUX_BASE_URL) and retry.`,
      { code: 'NETWORK_ERROR', status, cause: error },
    )
  }
}
