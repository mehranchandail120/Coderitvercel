// POST /api/vercel-oauth
//
// Exchanges a Vercel OAuth "code" (from the authorize redirect) for a
// long-lived access token, using this app's Client Secret — which lives
// only here, as a Vercel environment variable, and never reaches the
// CoderIt Flutter app. Mirrors the same shape as the existing GitHub
// OAuth proxy (coderitgithub.vercel.app/api/github-oauth).
//
// Required environment variables on this Vercel project:
//   CODERIT_VERCEL_OAUTH_CLIENT_ID     — the Client ID from the Vercel App
//                                         (Apps tab in Team Settings), same
//                                         value baked into vercel_service.dart
//                                         in the Flutter app
//   CODERIT_VERCEL_OAUTH_CLIENT_SECRET — the Client Secret generated in that
//                                         same App's Authentication tab —
//                                         SECRET, only ever set here, never
//                                         in client code
//   CODERIT_VERCEL_OAUTH_REDIRECT_URI  — must exactly match one of the
//                                         Authorization Callback URLs
//                                         configured on the Vercel App, e.g.
//                                         https://coderitvercel.vercel.app/mobile-callback.html
//
// Note: these use a CODERIT_ prefix rather than a bare VERCEL_ prefix —
// Vercel's own dashboard treats any env var name starting with "VERCEL_"
// as one of its reserved/system-populated variables, which greys out the
// Value field in the New Project import wizard and blocks manual entry.

const TOKEN_ENDPOINT = 'https://api.vercel.com/v2/oauth/access_token';

module.exports = async (req, res) => {
  // Basic CORS so this can also be called from a browser during testing;
  // the Flutter app calls it directly over HTTPS, not from a page origin.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed.' });
    return;
  }

  const { code } = req.body || {};
  if (!code) {
    res.status(400).json({ message: 'Missing "code" in request body.' });
    return;
  }

  const clientId = process.env.CODERIT_VERCEL_OAUTH_CLIENT_ID;
  const clientSecret = process.env.CODERIT_VERCEL_OAUTH_CLIENT_SECRET;
  const redirectUri = process.env.CODERIT_VERCEL_OAUTH_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    res.status(500).json({
      message:
        'Server is missing CODERIT_VERCEL_OAUTH_CLIENT_ID / CODERIT_VERCEL_OAUTH_CLIENT_SECRET / CODERIT_VERCEL_OAUTH_REDIRECT_URI env vars.',
    });
    return;
  }

  try {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    });

    const vercelResp = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const data = await vercelResp.json();

    if (!vercelResp.ok || !data.access_token) {
      res.status(vercelResp.status || 400).json({
        message:
          data.error_description || data.error || 'Vercel rejected the token exchange.',
      });
      return;
    }

    // Pass the access token straight through — this is the only secret
    // that reaches the app, and it's scoped to whatever permissions the
    // Vercel App was configured with, not this proxy's own credentials.
    res.status(200).json({ access_token: data.access_token, team_id: data.team_id || null });
  } catch (err) {
    res.status(500).json({ message: 'Could not reach Vercel: ' + err.message });
  }
};
