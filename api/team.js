import { fromApp, key, limited, send, TEAM_REQUIRED, teamAllowed } from './_lib.js'

/*
 * GET /api/team: checks a team access code (X-Krustr-Team) before the app saves it. 200 when it's right (or
 * when no code is required), 401 when it isn't. Few tries per network, so codes can't be guessed.
 */

export default function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' }, { Allow: 'GET' })
  if (!fromApp(req)) return send(res, 403, { error: 'This address is for the Krustr Studio app.' })
  if (limited(req, 'team', 10)) {
    return send(res, 429, { error: 'Too many tries. Wait a few minutes and try again.' }, { 'Retry-After': '300' })
  }
  if (!teamAllowed(req)) return send(res, 401, { ...TEAM_REQUIRED, error: "That code isn't right. Check it with whoever runs Krustr Studio for your church." })
  send(res, 200, { ok: true, required: !!key('TEAM_ACCESS_CODE') })
}
