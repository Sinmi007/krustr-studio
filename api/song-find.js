import { call, fromApp, jsonBody, key, limited, send, TEAM_REQUIRED, teamAllowed } from './_lib.js'

/*
 * POST /api/song-find: which songs some sung lines could be from, for song following in Krustr Studio when the
 * worship team sings a song that isn't in the church's library. Genius's official API searches lyrics as well as
 * titles; only titles and artists come back (the app gets the words from LRCLIB and checks them against what it
 * heard). Needs GENIUS_ACCESS_TOKEN, a free Genius API client's access token.
 *
 *   { lines: string[] }  → { songs: { title, artist }[] }
 */

const MAX_LINES = 4
const MAX_LINE = 200
const MAX_SONGS = 12

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, { Allow: 'POST' })
  if (!fromApp(req)) return send(res, 403, { error: 'This address is for the Krustr Studio app.' })
  if (!teamAllowed(req)) return send(res, 401, TEAM_REQUIRED)
  if (limited(req, 'song-find', 120)) {
    return send(res, 429, { error: 'Too many song searches from this network. Try again in a few minutes.' }, { 'Retry-After': '120' })
  }
  const b = await jsonBody(req, 4_000)
  const lines = Array.isArray(b?.lines) ? b.lines.filter((l) => typeof l === 'string' && l.trim()).map((l) => l.trim().slice(0, MAX_LINE)) : []
  if (!lines.length || lines.length > MAX_LINES) return send(res, 400, { error: `Send one to ${MAX_LINES} sung lines.` })
  const token = key('GENIUS_ACCESS_TOKEN')
  if (!token) return send(res, 503, { error: "Krustr Studio's song search isn't set up.", notSetUp: true })

  const answers = await Promise.all(
    lines.map((q) =>
      call(`https://api.genius.com/search?q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } }, 10_000)
    )
  )
  if (answers.some((a) => a && (a.status === 401 || a.status === 403))) {
    console.error('Genius refused the relay token')
    return send(res, 502, { error: "Krustr Studio's song search isn't working right now." })
  }
  const seen = new Set()
  const songs = []
  for (const a of answers) {
    if (!a?.ok) continue
    const body = await a.json().catch(() => null)
    for (const hit of body?.response?.hits ?? []) {
      const r = hit?.result
      if (hit?.type !== 'song' || !r?.title) continue
      const song = { title: String(r.title).slice(0, 200), artist: String(r.primary_artist?.name ?? '').slice(0, 200) }
      const id = `${song.title}|${song.artist}`.toLowerCase()
      if (seen.has(id)) continue
      seen.add(id)
      songs.push(song)
    }
  }
  return send(res, 200, { songs: songs.slice(0, MAX_SONGS) })
}
