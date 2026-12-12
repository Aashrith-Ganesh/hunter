const DIFFICULTIES = new Set(['easy', 'normal', 'hardcore'])
const PLATFORMS = new Set(['desktop', 'mobile'])
const MAX_SCORE_BY_DIFFICULTY = { easy: 780, normal: 840, hardcore: 880 }
const TOP_N = 10
const MAX_NAME_LENGTH = 20
const NAME_RAW_CEILING = 200

function isUnsafeNameChar(code) {
  return (
    code < 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    (code >= 0x200b && code <= 0x200f) ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069) ||
    code === 0x2060 ||
    code === 0xfeff
  )
}

function cleanName(raw) {
  const normalized = raw.normalize('NFC')
  let cleaned = ''
  for (const ch of normalized) {
    if (!isUnsafeNameChar(ch.codePointAt(0))) cleaned += ch
  }
  return cleaned.replace(/\s+/g, ' ').trim()
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

async function handleGetLeaderboard(url, env) {
  const difficulty = url.searchParams.get('difficulty')?.toLowerCase()
  const platform = url.searchParams.get('platform')?.toLowerCase()

  if (!difficulty || !DIFFICULTIES.has(difficulty)) {
    return json({ detail: 'difficulty query param required: easy, normal, or hardcore' }, 400)
  }
  if (!platform || !PLATFORMS.has(platform)) {
    return json({ detail: 'platform query param required: desktop or mobile' }, 400)
  }

  const { results } = await env.DB.prepare(
    `SELECT id, name, score, theme, difficulty, platform, pursuit, created_at
     FROM leaderboard
     WHERE difficulty = ? AND platform = ?
     ORDER BY score DESC, created_at ASC
     LIMIT ?`,
  )
    .bind(difficulty, platform, TOP_N)
    .all()

  return json((results ?? []).map((row) => ({ ...row, pursuit: Boolean(row.pursuit) })))
}

async function handlePostLeaderboard(request, env) {
  let body
  try {
    body = await request.json()
  } catch {
    return json({ detail: 'Invalid JSON body' }, 422)
  }

  if (!body || typeof body !== 'object') {
    return json({ detail: 'Invalid JSON body' }, 422)
  }

  if (typeof body.name !== 'string' || body.name.length < 1 || body.name.length > NAME_RAW_CEILING) {
    return json({ detail: `name must be 1..${NAME_RAW_CEILING} characters` }, 422)
  }
  const name = cleanName(body.name)
  if (!name || name.length > MAX_NAME_LENGTH) {
    return json({ detail: `name must be 1..${MAX_NAME_LENGTH} characters` }, 422)
  }

  const theme = body.theme === undefined ? 'ocean' : body.theme
  if (theme !== 'ocean') {
    return json({ detail: "theme must be 'ocean' in v1" }, 422)
  }

  const difficultyRaw = body.difficulty === undefined ? 'normal' : body.difficulty
  if (typeof difficultyRaw !== 'string' || !DIFFICULTIES.has(difficultyRaw.toLowerCase())) {
    return json({ detail: 'difficulty must be easy, normal, or hardcore' }, 422)
  }
  const difficulty = difficultyRaw.toLowerCase()

  if (typeof body.platform !== 'string' || !PLATFORMS.has(body.platform.toLowerCase())) {
    return json({ detail: 'platform must be desktop or mobile' }, 422)
  }
  const platform = body.platform.toLowerCase()

  const ceiling = MAX_SCORE_BY_DIFFICULTY[difficulty]
  if (!Number.isInteger(body.score) || body.score < 0 || body.score > ceiling) {
    return json({ detail: `score must be an integer between 0 and ${ceiling} for difficulty '${difficulty}'` }, 422)
  }

  const pursuit = body.pursuit === true ? 1 : 0

  let clientId = null
  if (body.client_id !== undefined && body.client_id !== null) {
    if (typeof body.client_id !== 'string' || body.client_id.length > 64) {
      return json({ detail: 'client_id must be at most 64 characters' }, 422)
    }
    clientId = body.client_id.trim() || null
  }

  if (clientId) {
    const existing = await env.DB.prepare(
      'SELECT MAX(score) AS best FROM leaderboard WHERE difficulty = ? AND platform = ? AND client_id = ?',
    )
      .bind(difficulty, platform, clientId)
      .first()
    if (existing?.best !== null && existing?.best !== undefined && existing.best > body.score) {
      return json({ status: 'kept' }, 201)
    }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM leaderboard WHERE difficulty = ? AND platform = ? AND client_id = ?').bind(
        difficulty,
        platform,
        clientId,
      ),
      env.DB.prepare(
        'INSERT INTO leaderboard (name, score, theme, difficulty, platform, pursuit, client_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).bind(name, body.score, theme, difficulty, platform, pursuit, clientId),
    ])
  } else {
    await env.DB.prepare(
      'INSERT INTO leaderboard (name, score, theme, difficulty, platform, pursuit) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(name, body.score, theme, difficulty, platform, pursuit)
      .run()
  }

  return json({ status: 'added' }, 201)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return json({ status: 'ok' })
    }

    if (url.pathname === '/api/leaderboard') {
      if (request.method === 'GET') return handleGetLeaderboard(url, env)
      if (request.method === 'POST') return handlePostLeaderboard(request, env)
      return json({ detail: 'Method Not Allowed' }, 405)
    }

    if (url.pathname.startsWith('/api/')) {
      return json({ detail: 'Not Found' }, 404)
    }

    return env.ASSETS.fetch(request)
  },
}
