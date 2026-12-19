const DEFAULT_SUPABASE_URL = 'https://vddlexiiyaktgbkcpjbu.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ERHHRievlxVNKf2A7-aswA_O9tZebRS';
const ADMIN_EMAIL_LOWER = 'imadelghaidouni8@gmail.com';
const ACCESS_CODE_REGEX = /^[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}$/;
const ACCESS_DENIED_MSG = 'Access Denied: Invalid or already used 16-character access code.';
const EMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

const DISPOSABLE_DOMAINS = new Set([
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'temp-mail.ru', 'tmpmail.org', 'tmpmail.net',
  '10minutemail.com', '10minutemail.net', '10minutemail.org',
  'mailinator.com', 'mailinator.net', 'mailinator.org', 'mailinator2.com',
  'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamail.biz', 'guerrillamail.de', 'guerrillamail.info', 'guerrillamailblock.com',
  'sharklasers.com', 'grr.la', 'pokemail.net', 'spam4.me',
  'yopmail.com', 'yopmail.fr', 'yopmail.net', 'cool.fr.nf', 'jetable.fr.nf', 'nospam.ze.tc', 'nomail.xl.cx',
  'test.com', 'test.org', 'test.net', 'example.com', 'example.org', 'example.net',
  'fake.com', 'fake.org', 'fake.net', 'fakeinbox.com', 'fakemail.net', 'fakemailgenerator.com',
  'maildrop.cc', 'trashmail.com', 'trashmail.net', 'trashmail.org', 'throwawaymail.com', 'throwaway.email',
  'dispostable.com', 'getnada.com', 'nada.email', 'mohmal.com', 'mintemail.com', 'burnermail.io',
  'tempr.email', 'emailondeck.com', 'spamgourmet.com', 'mailnesia.com', 'mytemp.email', 'incognitomail.org',
  'invalid.com', 'noemail.com', 'none.com', 'null.com', 'asdf.com', 'qwerty.com', 'localhost.com',
  'mailcatch.com', 'inboxkitten.com', 'harakirimail.com', 'tempinbox.com', 'crazymailing.com', 'dropmail.me',
  'emailfake.com', 'generator.email', 'mail-temporaire.fr', 'moakt.com', 'tempmailo.com'
]);

const verifiedTokenCache = new Map();

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function pickValidSupabaseUrl(candidates, fallback = DEFAULT_SUPABASE_URL) {
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (host.endsWith('.workers.dev') || host === 'supabase.co' || host === 'supabase.com') {
        continue;
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return trimmed;
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return fallback;
}

function getSupabaseConfig(env = {}) {
  const resolvedUrl = pickValidSupabaseUrl([env.VITE_SUPABASE_URL, env.SUPABASE_URL]);
  const resolvedKey =
    (typeof env.VITE_SUPABASE_ANON_KEY === 'string' && env.VITE_SUPABASE_ANON_KEY.trim()) ||
    (typeof env.SUPABASE_ANON_KEY === 'string' && env.SUPABASE_ANON_KEY.trim()) ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey =
    (typeof env.SUPABASE_SERVICE_ROLE_KEY === 'string' && env.SUPABASE_SERVICE_ROLE_KEY.trim()) || '';
  return { resolvedUrl, resolvedKey, serviceRoleKey };
}

async function resolveGeminiApiKey(env = {}) {
  const procEnv = (typeof globalThis !== 'undefined' && globalThis.process && globalThis.process.env)
    ? globalThis.process.env
    : {};
  const candidates = [
    env.GEMINI_API_KEY,
    env.VITE_GEMINI_API_KEY,
    env.GOOGLE_API_KEY,
    env.GOOGLE_GEMINI_API_KEY,
    env.GOOGLE_AI_API_KEY,
    env.GEMINI_KEY,
    procEnv.GEMINI_API_KEY,
    procEnv.VITE_GEMINI_API_KEY,
    procEnv.GOOGLE_API_KEY,
    procEnv.GOOGLE_GEMINI_API_KEY
  ];
  for (const raw of candidates) {
    let value = raw;
    if (value && typeof value === 'object' && typeof value.get === 'function') {
      try {
        value = await value.get();
      } catch {
        continue;
      }
    }
    if (typeof value !== 'string') continue;
    const cleaned = value.trim().replace(/^["']|["']$/g, '').trim();
    if (cleaned) return cleaned;
  }
  return '';
}

function validateEmailAddress(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return { valid: false, message: 'Please enter a valid email address (e.g., name@gmail.com).' };
  }
  const parts = email.split('@');
  const domain = parts[1] || '';
  if (!domain || domain.includes('..') || DISPOSABLE_DOMAINS.has(domain)) {
    return { valid: false, message: 'Disposable or temporary email addresses are not allowed.' };
  }
  return { valid: true, email, domain };
}

async function verifySupabaseBearerToken(authHeader, env) {
  const match = String(authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return null;
  const accessToken = match[1].trim();
  const now = Date.now();
  const cached = verifiedTokenCache.get(accessToken);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const { resolvedUrl, resolvedKey } = getSupabaseConfig(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const userRes = await fetch(`${resolvedUrl}/auth/v1/user`, {
      signal: controller.signal,
      headers: {
        apikey: resolvedKey,
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!userRes.ok) return null;
    const authUser = await userRes.json();
    if (!authUser || !authUser.id) return null;
    if (verifiedTokenCache.size > 200) {
      verifiedTokenCache.clear();
    }
    verifiedTokenCache.set(accessToken, { user: authUser, expiresAt: now + 5 * 60 * 1000 });
    return authUser;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isSimpleGreeting(question) {
  const normalized = String(question || '')
    .trim()
    .toLowerCase()
    .replace(/[!.,?؟،:;]+/g, '')
    .replace(/\s+/g, ' ');
  if (!normalized || normalized.length > 36) return false;
  return /^(hi|hello|hey|yo|bonjour|salut|bonsoir|coucou|salam|slm|salam alaykom|salam alaykoum|assalamu alaykum|marhaba|ahlan|مرحبا|مرحباً|أهلا|أهلاً|اهلا|سلام|السلام عليكم|صباح الخير|مساء الخير|شكرا|شكراً|merci|thanks|thank you|ok|okay|test)(\s+(there|ai|advisor|team|bro|friend))?$/i.test(normalized);
}

function buildCompactErpSummary(rawContext) {
  const ctx = rawContext && typeof rawContext === 'object' ? rawContext : {};
  const today = ctx.todayPerformance || {};
  const inv = ctx.inventorySummary || {};
  return JSON.stringify({
    skuCount: Number(inv.totalSkuCount || 0),
    lowStockAlerts: Number(inv.lowStockOrOutCount || 0),
    todayNetProfitDH: Number(today.netProfitTodayDH || 0),
    cashDrawerDH: Number(today.cashDrawerBalanceDH || 0),
    pendingClientDebtDH: Number(ctx.clientCredits?.totalPendingReceivableDH || 0),
    pendingSupplierDebtDH: Number(ctx.suppliersPayables?.totalPendingPayableDH || 0)
  });
}

function mapUpstreamError(statusCode, errMsg) {
  if (/abort|timeout/i.test(errMsg)) {
    return { status: 504, errorCode: 'TIMEOUT', error: 'The AI Advisor took too long to respond. Please try again.' };
  }
  if (statusCode === 400 && /API_KEY_INVALID|API key not valid/i.test(errMsg)) {
    return { status: 502, errorCode: 'API_KEY_INVALID', error: 'The configured Gemini API key appears invalid. Verify GEMINI_API_KEY in Cloudflare Workers > Settings > Variables & Secrets.' };
  }
  if (statusCode === 403 || /PERMISSION_DENIED/i.test(errMsg)) {
    return { status: 403, errorCode: 'PERMISSION_DENIED', error: 'Gemini API access was denied. Check GEMINI_API_KEY permissions in Cloudflare Workers > Settings > Variables & Secrets.' };
  }
  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(errMsg)) {
    return { status: 429, errorCode: 'RESOURCE_EXHAUSTED', error: 'AI Advisor request quota reached temporarily. Please wait a moment and try again.' };
  }
  return { status: 502, error: 'Unable to reach Gemini AI Advisor right now. Please try again in a moment.' };
}

function extractTextFromInteraction(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const chunks = [];
  if (Array.isArray(payload.outputs)) {
    for (const out of payload.outputs) {
      if (out && typeof out.text === 'string') chunks.push(out.text);
      if (Array.isArray(out?.content)) {
        for (const c of out.content) {
          if (c?.type === 'text' && typeof c.text === 'string') chunks.push(c.text);
        }
      }
    }
  }
  if (Array.isArray(payload.steps)) {
    for (const step of payload.steps) {
      if (Array.isArray(step?.content)) {
        for (const c of step.content) {
          if (c?.type === 'text' && typeof c.text === 'string') chunks.push(c.text);
        }
      }
    }
  }
  return chunks.join('').trim();
}

export async function handleAiAdvisor(request, env) {
  const authUser = await verifySupabaseBearerToken(request.headers.get('authorization'), env);
  if (!authUser) {
    return jsonResponse({ error: 'Please sign in to your Enterprise-ERP account to use the AI Advisor.' }, 401);
  }

  const geminiApiKey = await resolveGeminiApiKey(env);
  if (!geminiApiKey) {
    return jsonResponse({
      errorCode: 'GEMINI_NOT_CONFIGURED',
      error: 'No GEMINI_API_KEY secret was found on this Cloudflare Worker. Open Cloudflare Dashboard > Workers & Pages > your Worker > Settings > Variables and Secrets (NOT Build variables), add Secret named GEMINI_API_KEY with your Google AI Studio key (AIza...), and click Deploy.'
    }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const rawQuestion = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!rawQuestion) {
    return jsonResponse({ error: 'Please enter a question or pick one of the quick insights.' }, 400);
  }
  const question = rawQuestion.slice(0, 2000);
  const greetingOnly = isSimpleGreeting(question);
  const wantsStream = body?.stream === true || String(request.headers.get('accept') || '').includes('text/event-stream');

  const rawHistory = Array.isArray(body?.history) ? body.history : [];
  const cleanHistory = rawHistory
    .slice(-8)
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      text: m.text.trim().slice(0, 1500)
    }));

  let contextJson = '{}';
  if (greetingOnly) {
    contextJson = buildCompactErpSummary(body?.erpContext);
  } else {
    try {
      const serialized = JSON.stringify(body?.erpContext ?? {});
      contextJson = serialized.length > 16000 ? `${serialized.slice(0, 16000)}...` : serialized;
    } catch {
      contextJson = '{}';
    }
  }

  const systemInstruction = greetingOnly
    ? 'You are Enterprise-ERP AI Advisor for Moroccan shops. Reply warmly in 1-2 short sentences in the exact language of the user (Arabic, French, or English), briefly mentioning you are ready to analyze their live DH sales, stock, credits, and cash drawer.'
    : 'You are Enterprise-ERP AI Advisor (Moroccan retail & warehouse analyst). Reply strictly in the user\'s latest language (Arabic/Darija, French, or English). Use only the provided live ERP JSON snapshot in DH—never invent numbers, products, or clients. Be concise, direct, and structured with short bullets.';

  const inputTurns = cleanHistory.map((msg) => ({
    type: msg.role === 'assistant' ? 'model_output' : 'user_input',
    content: [{ type: 'text', text: msg.text }]
  }));
  inputTurns.push({
    type: 'user_input',
    content: [{
      type: 'text',
      text: greetingOnly
        ? `Quick KPIs: ${contextJson}\nUser: ${question}`
        : `Live ERP JSON (DH): ${contextJson}\n\nQuestion: ${question}`
    }]
  });

  const advisorModel = 'gemini-helium';
  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => controller.abort(), 22000);

  try {
    const upstreamRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiApiKey,
        'User-Agent': 'aistudio-build',
        ...(wantsStream ? { Accept: 'text/event-stream' } : {})
      },
      body: JSON.stringify({
        model: advisorModel,
        input: inputTurns,
        system_instruction: systemInstruction,
        store: false,
        ...(wantsStream ? { stream: true } : {})
      })
    });

    if (!upstreamRes.ok) {
      const errText = await upstreamRes.text().catch(() => '');
      const mapped = mapUpstreamError(upstreamRes.status, errText);
      return jsonResponse({
        ...(mapped.errorCode ? { errorCode: mapped.errorCode } : {}),
        error: mapped.error
      }, mapped.status);
    }

    const upstreamType = String(upstreamRes.headers.get('content-type') || '').toLowerCase();

    if (wantsStream && upstreamRes.body && upstreamType.includes('text/event-stream')) {
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();

      const stream = new ReadableStream({
        async start(streamController) {
          const emit = (obj) => {
            streamController.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
          };

          const reader = upstreamRes.body.getReader();
          let buffer = '';
          let emittedAny = false;

          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const parts = buffer.split(/\r?\n\r?\n/);
              buffer = parts.pop() || '';
              for (const part of parts) {
                const line = part.split(/\r?\n/).find((l) => l.startsWith('data:'));
                if (!line) continue;
                const raw = line.slice(5).trim();
                if (!raw || raw === '[DONE]') continue;
                let evt;
                try { evt = JSON.parse(raw); } catch { continue; }
                if (evt.event_type === 'step.delta' && evt.delta?.type === 'text' && evt.delta.text) {
                  emittedAny = true;
                  emit({ delta: evt.delta.text });
                } else if (evt.error) {
                  emit({ error: String(evt.error.message || evt.error) });
                }
              }
            }
            if (!emittedAny) {
              emit({ error: 'The AI Advisor returned an empty response. Please try again.' });
            } else {
              emit({ done: true, model: advisorModel });
            }
          } catch (err) {
            const mapped = mapUpstreamError(502, String(err?.message || err));
            emit({ error: mapped.error, errorCode: mapped.errorCode });
          } finally {
            clearTimeout(timeoutTimer);
            streamController.close();
          }
        },
        cancel() {
          clearTimeout(timeoutTimer);
          controller.abort();
        }
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'X-Accel-Buffering': 'no'
        }
      });
    }

    const payload = await upstreamRes.json().catch(() => ({}));
    const replyText = extractTextFromInteraction(payload);
    if (!replyText) {
      return jsonResponse({ error: 'The AI Advisor returned an empty response. Please try asking again.' }, 502);
    }
    return jsonResponse({
      reply: replyText,
      model: advisorModel,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    const mapped = mapUpstreamError(502, String(error?.message || error));
    return jsonResponse({
      ...(mapped.errorCode ? { errorCode: mapped.errorCode } : {}),
      error: mapped.error
    }, mapped.status);
  } finally {
    clearTimeout(timeoutTimer);
  }
}

async function handleVerifyEmail(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ valid: false, message: 'Invalid request body.' }, 400);
  }
  const check = validateEmailAddress(body?.email);
  if (!check.valid) return jsonResponse(check, 400);
  return jsonResponse({ valid: true, email: check.email, domain: check.domain });
}

async function handleRegisterWithCode(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid request body.' }, 400);
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  const rawCode = typeof body?.accessCode === 'string' ? body.accessCode : '';
  const termsAccepted = Boolean(body?.termsAccepted === true);

  if (!termsAccepted) {
    return jsonResponse({ ok: false, error: 'You must agree to the Terms of Service and Privacy Policy and confirm you are 18 years or older.' }, 400);
  }
  if (!password || password.length < 6) {
    return jsonResponse({ ok: false, error: 'Password must be at least 6 characters long.' }, 400);
  }
  const emailCheck = validateEmailAddress(body?.email);
  if (!emailCheck.valid) {
    return jsonResponse({ ok: false, error: emailCheck.message }, 400);
  }
  const email = emailCheck.email;

  if (email === ADMIN_EMAIL_LOWER) {
    return jsonResponse({ ok: false, fallbackClientSignup: true });
  }

  const cleanedCode = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const formattedCode = cleanedCode.length === 16 ? cleanedCode.match(/.{1,4}/g).join('-') : rawCode.trim().toUpperCase();
  if (!ACCESS_CODE_REGEX.test(formattedCode)) {
    return jsonResponse({ ok: false, error: ACCESS_DENIED_MSG }, 403);
  }

  const { resolvedUrl, serviceRoleKey } = getSupabaseConfig(env);
  if (!serviceRoleKey) {
    return jsonResponse({ ok: false, fallbackClientSignup: true });
  }

  try {
    const lookupRes = await fetch(
      `${resolvedUrl}/rest/v1/access_codes?select=id,code,status,assigned_email&code=eq.${encodeURIComponent(formattedCode)}&limit=1`,
      { headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` } }
    );
    if (!lookupRes.ok) {
      return jsonResponse({ ok: false, error: 'Unable to verify the 16-character access code right now.' }, 502);
    }
    const rows = await lookupRes.json().catch(() => []);
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || String(row.status || '').toLowerCase() !== 'active') {
      return jsonResponse({ ok: false, error: ACCESS_DENIED_MSG }, 403);
    }
    const boundEmail = String(row.assigned_email || '').trim().toLowerCase();
    if (boundEmail && boundEmail !== email) {
      return jsonResponse({ ok: false, error: ACCESS_DENIED_MSG }, 403);
    }

    const createRes = await fetch(`${resolvedUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          terms_accepted_at: new Date().toISOString(),
          age_18_confirmed: true,
          access_code_used: formattedCode
        }
      })
    });
    const createdPayload = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      return jsonResponse({ ok: false, error: createdPayload?.msg || createdPayload?.message || 'Unable to create account.' }, createRes.status >= 400 ? createRes.status : 400);
    }

    await fetch(`${resolvedUrl}/rest/v1/access_codes?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ status: 'used', assigned_email: email, used_at: new Date().toISOString() })
    });

    return jsonResponse({ ok: true, email, emailConfirmed: true });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Registration service error.' }, 502);
  }
}

async function handleDeleteAccount(request, env) {
  const authUser = await verifySupabaseBearerToken(request.headers.get('authorization'), env);
  if (!authUser) {
    return jsonResponse({ error: 'Invalid or expired authentication session.' }, 401);
  }
  const accessToken = String(request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const { resolvedUrl, resolvedKey, serviceRoleKey } = getSupabaseConfig(env);
  const userId = encodeURIComponent(String(authUser.id));
  const dbKey = serviceRoleKey || resolvedKey;
  const dbAuth = serviceRoleKey ? `Bearer ${serviceRoleKey}` : `Bearer ${accessToken}`;

  const deleteRecordsRes = await fetch(`${resolvedUrl}/rest/v1/erp_records?user_id=eq.${userId}`, {
    method: 'DELETE',
    headers: { apikey: dbKey, Authorization: dbAuth, Prefer: 'return=minimal' }
  });
  if (!deleteRecordsRes.ok) {
    return jsonResponse({ error: 'Unable to delete ERP records.' }, 502);
  }

  let authDeleted = false;
  if (serviceRoleKey) {
    const deleteAuthRes = await fetch(`${resolvedUrl}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` }
    });
    authDeleted = deleteAuthRes.ok;
  }

  return jsonResponse({ ok: true, authDeleted });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (request.method === 'GET' && pathname === '/config.js') {
      const { resolvedUrl, resolvedKey } = getSupabaseConfig(env);
      const safeKey = resolvedKey === DEFAULT_SUPABASE_PUBLISHABLE_KEY ? '' : resolvedKey;
      const config = {
        VITE_SUPABASE_URL: resolvedUrl,
        VITE_SUPABASE_ANON_KEY: safeKey,
        SUPABASE_URL: resolvedUrl,
        SUPABASE_ANON_KEY: safeKey,
        supabaseUrl: resolvedUrl,
        supabaseAnonKey: safeKey
      };
      return new Response(`window.__ERP_CONFIG__ = ${JSON.stringify(config)};`, {
        status: 200,
        headers: {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store'
        }
      });
    }

    if (request.method === 'POST' && pathname === '/api/ai/advisor') {
      return handleAiAdvisor(request, env);
    }
    if (request.method === 'POST' && pathname === '/api/auth/verify-email') {
      return handleVerifyEmail(request);
    }
    if (request.method === 'POST' && pathname === '/api/auth/register-with-code') {
      return handleRegisterWithCode(request, env);
    }
    if (request.method === 'POST' && pathname === '/api/account/delete') {
      return handleDeleteAccount(request, env);
    }

    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  }
};
