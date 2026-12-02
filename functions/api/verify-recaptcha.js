/**
 * Cloudflare Pages Function: /api/verify-recaptcha
 *
 * Verifies a reCAPTCHA v3 token server-side.
 * The secret key is stored as a Cloudflare Pages environment variable:
 *   RECAPTCHA_SECRET_KEY
 *
 * Returns: { success: true } or { success: false, error: "..." }
 */
export async function onRequestPost(context) {
  const { request, env } = context;

  // CORS headers — allow requests from capplan.online
  const corsHeaders = {
    'Access-Control-Allow-Origin': 'https://capplan.online',
    'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };

  try {
    const body = await request.json();
    const token = body?.token;

    if (!token) {
      return new Response(JSON.stringify({ success: false, error: 'No token provided' }), {
        status: 400, headers: corsHeaders
      });
    }

    const secretKey = env.RECAPTCHA_SECRET_KEY;
    if (!secretKey) {
      // If secret not configured, fail open in dev (log warning)
      console.warn('RECAPTCHA_SECRET_KEY not set — skipping verification');
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // Verify with Google
    const verifyResp = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `secret=${encodeURIComponent(secretKey)}&response=${encodeURIComponent(token)}`,
    });

    const result = await verifyResp.json();

    // v3 score: 0.0 (bot) → 1.0 (human). Threshold 0.5 is standard.
    const SCORE_THRESHOLD = 0.5;
    const passed = result.success && result.score >= SCORE_THRESHOLD;

    if (!passed) {
      console.warn('reCAPTCHA failed:', result);
      return new Response(JSON.stringify({ success: false, error: 'Bot check failed' }), {
        status: 403, headers: corsHeaders
      });
    }

    return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });

  } catch (err) {
    console.error('verify-recaptcha error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Verification error' }), {
      status: 500, headers: corsHeaders
    });
  }
}

// Handle preflight
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': 'https://capplan.online',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }
  });
}
