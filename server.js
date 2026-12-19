import express from 'express';
import path from 'path';
import dns from 'node:dns/promises';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const staticDir = path.join(__dirname, 'Nouveau dossier');

const DEFAULT_SUPABASE_URL = 'https://vddlexiiyaktgbkcpjbu.supabase.co';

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

function getSupabaseServerConfig() {
  const resolvedUrl = pickValidSupabaseUrl([
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_URL
  ]);
  const resolvedKey =
    (typeof process.env.VITE_SUPABASE_ANON_KEY === 'string' && process.env.VITE_SUPABASE_ANON_KEY.trim()) ||
    (typeof process.env.SUPABASE_ANON_KEY === 'string' && process.env.SUPABASE_ANON_KEY.trim()) ||
    'sb_publishable_ERHHRievlxVNKf2A7-aswA_O9tZebRS';
  const serviceRoleKey =
    (typeof process.env.SUPABASE_SERVICE_ROLE_KEY === 'string' && process.env.SUPABASE_SERVICE_ROLE_KEY.trim()) ||
    '';
  return { resolvedUrl, resolvedKey, serviceRoleKey };
}

function getGeminiApiKey() {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.VITE_GEMINI_API_KEY
  ];
  for (const raw of candidates) {
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
  }
  return '';
}

const verifiedTokenCache = new Map();
let cachedGeminiClient = null;
let cachedGeminiKey = '';

function getSharedGeminiClient(apiKey) {
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
    cachedGeminiKey = apiKey;
  }
  return cachedGeminiClient;
}

async function verifySupabaseBearerToken(authHeader) {
  const match = String(authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return null;
  const accessToken = match[1].trim();
  const now = Date.now();
  const cached = verifiedTokenCache.get(accessToken);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const { resolvedUrl, resolvedKey } = getSupabaseServerConfig();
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

app.use(express.json({ limit: '256kb' }));

const SERVER_EMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const SERVER_DISPOSABLE_DOMAINS = new Set([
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
  'emailfake.com', 'generator.email', 'guerrillamail.org', 'mail-temporaire.fr', 'moakt.com', 'tempmailo.com'
]);
const SERVER_RESERVED_TLDS = new Set([
  'test', 'example', 'invalid', 'localhost', 'local', 'lan', 'home', 'internal', 'arpa', 'fake', 'dummy'
]);
const SERVER_KNOWN_PROVIDERS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'hotmail.fr', 'hotmail.co.uk',
  'live.com', 'live.fr', 'msn.com', 'yahoo.com', 'yahoo.fr', 'yahoo.co.uk',
  'icloud.com', 'me.com', 'mac.com', 'proton.me', 'protonmail.com', 'pm.me',
  'zoho.com', 'zohomail.com', 'aol.com', 'gmx.com', 'gmx.fr', 'gmx.net',
  'yandex.com', 'tutanota.com', 'tuta.io', 'fastmail.com', 'hey.com'
]);
const SERVER_TYPO_DOMAINS = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmal.com': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'iclod.com': 'icloud.com'
};
const FAKE_LOCAL_WORDS = new Set([
  'test', 'testing', 'testuser', 'testaccount', 'fake', 'fakemail', 'fakeuser', 'dummy',
  'sample', 'example', 'admin', 'root', 'noreply', 'no-reply', 'null', 'none',
  'user', 'user123', 'random', 'anonymous', 'anon', 'spam', 'trash', 'temp',
  'tempmail', 'demo', 'trial', 'guest', 'nobody', 'someone', 'anything', 'whatever',
  'nothing', 'asdf', 'asdfgh', 'qwerty', 'azerty', 'zxcvbn', 'qazwsx', 'abcdef',
  'abcdefg', '123456', '1234567', '12345678', '654321'
]);
const FAKE_SLDS = new Set([
  'fake', 'test', 'testing', 'dummy', 'tempmail', 'throwaway', 'disposable',
  'sample', 'noreply', 'no-reply', 'example', 'asdf', 'qwerty', 'spam', 'trash', 'temp'
]);
const mxCache = new Map();

function validateLocalUsernameRules(localPart, domain) {
  const baseLocal = localPart.split('+')[0];
  const strippedAlphaNum = baseLocal.replace(/\./g, '');
  const isGmail = domain === 'gmail.com' || domain === 'googlemail.com';

  if (isGmail) {
    if (!/^[a-z0-9.]+$/.test(baseLocal) || baseLocal.startsWith('.') || baseLocal.endsWith('.') || baseLocal.includes('..')) {
      return 'Invalid Gmail address. Gmail usernames only allow letters (a-z), numbers (0-9), and single dots (.).';
    }
    if (strippedAlphaNum.length < 6 || strippedAlphaNum.length > 30) {
      return 'Invalid Gmail address. Real Gmail usernames must be between 6 and 30 characters long.';
    }
    if (!/[a-z]/.test(strippedAlphaNum)) {
      return 'Invalid Gmail address. Real Gmail accounts must contain at least one letter.';
    }
  } else {
    if (strippedAlphaNum.length < 2) {
      return 'Invalid email username. Please enter a real email address.';
    }
    if (SERVER_KNOWN_PROVIDERS.has(domain) && /^\d+$/.test(strippedAlphaNum)) {
      return `Invalid email address on "${domain}". Please use a real account username.`;
    }
  }

  const alphaNoTrailingDigits = strippedAlphaNum.replace(/\d+$/, '');
  if (
    FAKE_LOCAL_WORDS.has(strippedAlphaNum) ||
    FAKE_LOCAL_WORDS.has(baseLocal) ||
    FAKE_LOCAL_WORDS.has(alphaNoTrailingDigits)
  ) {
    return 'Random, test, or placeholder email addresses are not permitted. Please use your real email account.';
  }
  if (/(.)\1{4,}/.test(strippedAlphaNum)) {
    return 'This email looks randomly generated. Please enter your real email address.';
  }
  if (/^(?:qwerty|azerty|asdf|zxcv|qazwsx|12345|abcdef)/i.test(strippedAlphaNum) || /[bcdfghjklmnpqrstvwxz]{7,}/.test(strippedAlphaNum)) {
    return 'This email looks like a random or non-existent address. Please enter a real email account.';
  }
  return '';
}

async function resolveDomainHasMx(domain) {
  const now = Date.now();
  const cached = mxCache.get(domain);
  if (cached && cached.expiresAt > now) {
    return cached.result;
  }

  if (mxCache.size > 500) {
    mxCache.clear();
  }

  const lookupPromise = dns.resolveMx(domain).then((records) => {
    const validRecords = Array.isArray(records)
      ? records.filter((r) => r && typeof r.exchange === 'string' && r.exchange.trim() !== '' && r.exchange.trim() !== '.')
      : [];
    return { exists: validRecords.length > 0, transient: false };
  }).catch((err) => {
    const code = err && err.code ? String(err.code) : '';
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN' || code === 'EREFUSED') {
      return { exists: false, transient: false };
    }
    return { exists: false, transient: true };
  });

  const timeoutPromise = new Promise((resolve) => {
    setTimeout(() => resolve({ exists: false, transient: true }), 3500);
  });

  const result = await Promise.race([lookupPromise, timeoutPromise]);
  if (!result.transient) {
    mxCache.set(domain, { result, expiresAt: now + 10 * 60 * 1000 });
  }
  return result;
}

function validateServerEmailAddress(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || email.length > 254 || email.includes('..') || !SERVER_EMAIL_REGEX.test(email)) {
    return { valid: false, message: 'Please enter a valid email address (for example, name@gmail.com).' };
  }

  const [localPart, domain] = email.split('@');
  const labels = domain.split('.');
  const tld = labels[labels.length - 1] || '';
  const sld = labels[labels.length - 2] || '';

  if (SERVER_RESERVED_TLDS.has(tld) || /(.)\1{2,}/.test(tld)) {
    return { valid: false, message: `The domain "${domain}" is not a valid public email domain.` };
  }
  if (SERVER_TYPO_DOMAINS[domain]) {
    return { valid: false, message: `Invalid email provider "${domain}". Did you mean "${SERVER_TYPO_DOMAINS[domain]}"?` };
  }
  for (const blocked of SERVER_DISPOSABLE_DOMAINS) {
    if (domain === blocked || domain.endsWith(`.${blocked}`)) {
      return { valid: false, message: `Disposable or temporary email domains ("${domain}") are blocked. Please use a real email account.` };
    }
  }
  if (!SERVER_KNOWN_PROVIDERS.has(domain)) {
    if (sld.length < 2 || /^\d+$/.test(sld) || FAKE_SLDS.has(sld) || /(tempmail|throwaway|disposable|fakemail|mailinator|yopmail)/i.test(domain)) {
      return { valid: false, message: 'Please use a real email provider (such as Gmail, Outlook, Yahoo, iCloud) or a verified company domain.' };
    }
  }

  const localError = validateLocalUsernameRules(localPart, domain);
  if (localError) {
    return { valid: false, message: localError };
  }

  return { valid: true, email, domain };
}

const SERVER_ACCESS_CODE_REGEX = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const SERVER_ACCESS_DENIED_MSG = 'Access Denied: A valid 16-character license code is required.';
const ADMIN_EMAIL_LOWER = 'imadelghaidouni8@gmail.com';
const registerRateMap = new Map();

function isRegisterRateLimited(ip) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxAttempts = 20;
  const entry = registerRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (registerRateMap.size > 500) registerRateMap.clear();
    registerRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > maxAttempts;
}

app.post('/api/auth/verify-email', async (req, res) => {
  const rawEmail = req.body && typeof req.body.email === 'string' ? req.body.email : '';
  const check = validateServerEmailAddress(rawEmail);
  if (!check.valid) {
    res.status(400).json(check);
    return;
  }

  if (!SERVER_KNOWN_PROVIDERS.has(check.domain)) {
    const mxResult = await resolveDomainHasMx(check.domain);
    if (!mxResult.exists) {
      res.status(400).json({
        valid: false,
        message: mxResult.transient
          ? `Could not verify active mail servers for "${check.domain}". Please check your domain spelling or use a real Gmail/Outlook account.`
          : `The email domain "${check.domain}" does not exist or has no active mail servers to receive real emails.`
      });
      return;
    }
  }

  res.json({ valid: true, email: check.email, domain: check.domain });
});

app.post('/api/auth/register-with-code', async (req, res) => {
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (isRegisterRateLimited(clientIp)) {
    res.status(429).json({ ok: false, error: 'Too many registration attempts. Please wait a few minutes and try again.' });
    return;
  }

  const rawEmail = req.body && typeof req.body.email === 'string' ? req.body.email : '';
  const password = req.body && typeof req.body.password === 'string' ? req.body.password : '';
  const rawCode = req.body && typeof req.body.accessCode === 'string' ? req.body.accessCode : '';
  const termsAccepted = Boolean(req.body && req.body.termsAccepted === true);

  if (!termsAccepted) {
    res.status(400).json({ ok: false, error: 'You must agree to the Terms of Service and Privacy Policy and confirm you are 18 years or older.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ ok: false, error: 'Password must be at least 6 characters long.' });
    return;
  }

  const emailCheck = validateServerEmailAddress(rawEmail);
  if (!emailCheck.valid) {
    res.status(400).json({ ok: false, error: emailCheck.message });
    return;
  }
  const email = emailCheck.email;

  if (email === ADMIN_EMAIL_LOWER) {
    res.status(200).json({ ok: false, fallbackClientSignup: true });
    return;
  }

  const cleanedCode = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const formattedCode = cleanedCode.length === 16 ? cleanedCode.match(/.{1,4}/g).join('-') : rawCode.trim().toUpperCase();
  if (!SERVER_ACCESS_CODE_REGEX.test(formattedCode)) {
    res.status(403).json({ ok: false, error: SERVER_ACCESS_DENIED_MSG });
    return;
  }

  const { resolvedUrl, serviceRoleKey } = getSupabaseServerConfig();
  if (!serviceRoleKey) {
    res.status(200).json({ ok: false, fallbackClientSignup: true });
    return;
  }

  try {
    const codeLookupRes = await fetch(
      `${resolvedUrl}/rest/v1/access_codes?select=id,code,status,assigned_email&code=eq.${encodeURIComponent(formattedCode)}&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`
        }
      }
    );

    if (!codeLookupRes.ok) {
      res.status(502).json({ ok: false, error: 'Unable to verify the 16-character access code right now.' });
      return;
    }

    const rows = await codeLookupRes.json().catch(() => []);
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || String(row.status || '').toLowerCase() !== 'active') {
      res.status(403).json({ ok: false, error: SERVER_ACCESS_DENIED_MSG });
      return;
    }

    const boundEmail = String(row.assigned_email || '').trim().toLowerCase();
    if (boundEmail && boundEmail !== email) {
      res.status(403).json({ ok: false, error: SERVER_ACCESS_DENIED_MSG });
      return;
    }

    // Create the authorized user already email-confirmed because the 16-character license code verifies them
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
          email_unsubscribed: false,
          license_verified: true,
          access_code_verified: true
        }
      })
    });

    const createdPayload = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      const errMsg = String(createdPayload?.msg || createdPayload?.message || createdPayload?.error_description || createdPayload?.error || '');
      if (createRes.status === 422 || /already\s*(been\s*)?(registered|exists)|duplicate/i.test(errMsg)) {
        res.status(409).json({ ok: false, error: 'An account with this email already exists. Please sign in or reset your password.' });
        return;
      }
      res.status(502).json({ ok: false, error: errMsg || 'Unable to create account with this license code.' });
      return;
    }

    // Bind unassigned code atomically to the newly created client email
    if (!boundEmail && row.id) {
      const bindRes = await fetch(
        `${resolvedUrl}/rest/v1/access_codes?id=eq.${encodeURIComponent(String(row.id))}&assigned_email=is.null`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            Prefer: 'return=representation'
          },
          body: JSON.stringify({ assigned_email: email })
        }
      );
      if (!bindRes.ok) {
        if (createdPayload?.id) {
          await fetch(`${resolvedUrl}/auth/v1/admin/users/${encodeURIComponent(String(createdPayload.id))}`, {
            method: 'DELETE',
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`
            }
          }).catch(() => {});
        }
        res.status(502).json({ ok: false, error: 'Unable to bind the license code to your account. Please try again.' });
        return;
      }
      const boundRows = await bindRes.json().catch(() => []);
      if (!Array.isArray(boundRows) || boundRows.length === 0) {
        if (createdPayload?.id) {
          await fetch(`${resolvedUrl}/auth/v1/admin/users/${encodeURIComponent(String(createdPayload.id))}`, {
            method: 'DELETE',
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`
            }
          }).catch(() => {});
        }
        res.status(409).json({ ok: false, error: SERVER_ACCESS_DENIED_MSG });
        return;
      }
    }

    res.status(201).json({ ok: true, email, autoConfirmed: true });
  } catch (error) {
    console.error('License-verified registration route error:', error);
    res.status(500).json({ ok: false, error: 'Failed to complete license-verified registration.' });
  }
});

app.get('/config.js', (_req, res) => {
  res.type('application/javascript');
  const { resolvedUrl, resolvedKey } = getSupabaseServerConfig();
  const config = {
    VITE_SUPABASE_URL: resolvedUrl,
    VITE_SUPABASE_ANON_KEY: resolvedKey === 'sb_publishable_ERHHRievlxVNKf2A7-aswA_O9tZebRS' ? '' : resolvedKey,
    SUPABASE_URL: resolvedUrl,
    SUPABASE_ANON_KEY: resolvedKey === 'sb_publishable_ERHHRievlxVNKf2A7-aswA_O9tZebRS' ? '' : resolvedKey,
    supabaseUrl: resolvedUrl,
    supabaseAnonKey: resolvedKey === 'sb_publishable_ERHHRievlxVNKf2A7-aswA_O9tZebRS' ? '' : resolvedKey
  };
  res.send(`window.__ERP_CONFIG__ = ${JSON.stringify(config)};`);
});

app.post('/api/account/delete', async (req, res) => {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  const accessToken = match[1].trim();
  const { resolvedUrl, resolvedKey, serviceRoleKey } = getSupabaseServerConfig();

  try {
    const userResponse = await fetch(`${resolvedUrl}/auth/v1/user`, {
      headers: {
        apikey: resolvedKey,
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!userResponse.ok) {
      res.status(401).json({ error: 'Invalid or expired authentication session.' });
      return;
    }

    const authUser = await userResponse.json();
    if (!authUser || !authUser.id) {
      res.status(401).json({ error: 'Unable to verify authenticated user.' });
      return;
    }

    const userId = encodeURIComponent(String(authUser.id));
    const dbKey = serviceRoleKey || resolvedKey;
    const dbAuth = serviceRoleKey ? `Bearer ${serviceRoleKey}` : `Bearer ${accessToken}`;

    const deleteRecordsRes = await fetch(`${resolvedUrl}/rest/v1/erp_records?user_id=eq.${userId}`, {
      method: 'DELETE',
      headers: {
        apikey: dbKey,
        Authorization: dbAuth,
        Prefer: 'return=minimal'
      }
    });

    if (!deleteRecordsRes.ok) {
      const errText = await deleteRecordsRes.text();
      res.status(502).json({ error: `Unable to delete ERP records: ${errText || deleteRecordsRes.statusText}` });
      return;
    }

    let authDeleted = false;
    if (serviceRoleKey) {
      const deleteAuthRes = await fetch(`${resolvedUrl}/auth/v1/admin/users/${userId}`, {
        method: 'DELETE',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`
        }
      });
      if (!deleteAuthRes.ok) {
        const errText = await deleteAuthRes.text();
        res.status(502).json({ error: `ERP records deleted, but auth profile removal failed: ${errText || deleteAuthRes.statusText}` });
        return;
      }
      authDeleted = true;
    }

    res.json({ ok: true, recordsDeleted: true, authDeleted });
  } catch (error) {
    console.error('Account deletion route error:', error);
    res.status(500).json({ error: 'Failed to process account deletion request.' });
  }
});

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

function formatAdvisorUpstreamError(error) {
  const statusCode = Number(error?.status || error?.statusCode || 0);
  const errMsg = String(error?.message || error || 'Gemini API error');

  if (error?.name === 'AbortError' || /abort|timeout/i.test(errMsg)) {
    return {
      status: 504,
      errorCode: 'TIMEOUT',
      error: 'The AI Advisor took too long to respond. Please try again.'
    };
  }
  if (statusCode === 400 && /API_KEY_INVALID|API key not valid/i.test(errMsg)) {
    return {
      status: 502,
      errorCode: 'API_KEY_INVALID',
      error: 'The configured Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.'
    };
  }
  if (statusCode === 403 || /PERMISSION_DENIED/i.test(errMsg)) {
    return {
      status: 403,
      errorCode: 'PERMISSION_DENIED',
      error: 'Gemini API access was denied. Please check your API key permissions in Settings > Secrets.'
    };
  }
  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(errMsg)) {
    return {
      status: 429,
      errorCode: 'RESOURCE_EXHAUSTED',
      error: 'AI Advisor request quota reached temporarily. Please wait a moment and try again.'
    };
  }
  return {
    status: 502,
    error: 'Unable to reach Gemini AI Advisor right now. Please try again in a moment.'
  };
}

app.post('/api/ai/advisor', async (req, res) => {
  const authUser = await verifySupabaseBearerToken(req.headers.authorization);
  if (!authUser) {
    res.status(401).json({ error: 'Please sign in to your Enterprise-ERP account to use the AI Advisor.' });
    return;
  }

  const geminiApiKey = getGeminiApiKey();
  if (!geminiApiKey) {
    res.status(503).json({
      errorCode: 'GEMINI_NOT_CONFIGURED',
      error: 'Gemini AI Advisor is not configured yet. Add GEMINI_API_KEY in Settings > Secrets or your deployment environment variables and try again.'
    });
    return;
  }

  const rawQuestion = req.body && typeof req.body.question === 'string' ? req.body.question.trim() : '';
  if (!rawQuestion) {
    res.status(400).json({ error: 'Please enter a question or pick one of the quick insights.' });
    return;
  }
  const question = rawQuestion.slice(0, 2000);
  const greetingOnly = isSimpleGreeting(question);
  const wantsStream = req.body?.stream === true || String(req.headers.accept || '').includes('text/event-stream');

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const cleanHistory = rawHistory
    .slice(-8)
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      text: m.text.trim().slice(0, 1500)
    }));

  let contextJson = '{}';
  if (greetingOnly) {
    contextJson = buildCompactErpSummary(req.body?.erpContext);
  } else {
    try {
      const serialized = JSON.stringify(req.body?.erpContext ?? {});
      contextJson = serialized.length > 16000 ? `${serialized.slice(0, 16000)}...` : serialized;
    } catch {
      contextJson = '{}';
    }
  }

  const systemInstruction = greetingOnly
    ? 'You are Enterprise-ERP AI Advisor for Moroccan shops. Reply warmly in 1-2 short sentences in the exact language of the user (Arabic, French, or English), briefly mentioning you are ready to analyze their live DH sales, stock, credits, and cash drawer.'
    : 'You are Enterprise-ERP AI Advisor (Moroccan retail & warehouse analyst). Reply strictly in the user\'s latest language (Arabic/Darija, French, or English). Use only the provided live ERP JSON snapshot in DH—never invent numbers, products, or clients. Be concise, direct, and structured with short bullets.';

  const inputTurns = [];
  for (const msg of cleanHistory) {
    inputTurns.push({
      type: msg.role === 'assistant' ? 'model_output' : 'user_input',
      content: [{ type: 'text', text: msg.text }]
    });
  }

  inputTurns.push({
    type: 'user_input',
    content: [{
      type: 'text',
      text: greetingOnly
        ? `Quick KPIs: ${contextJson}\nUser: ${question}`
        : `Live ERP JSON (DH): ${contextJson}\n\nQuestion: ${question}`
    }]
  });

  const ai = getSharedGeminiClient(geminiApiKey);
  const advisorModel = 'gemini-helium';

  const abortController = new AbortController();
  const timeoutTimer = setTimeout(() => abortController.abort(), 22000);
  const onClientClose = () => {
    if (!res.writableEnded) abortController.abort();
  };
  req.on('close', onClientClose);

  if (wantsStream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const writeEvent = (obj) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(obj)}\n\n`);
      }
    };

    try {
      const stream = await ai.interactions.create({
        model: advisorModel,
        input: inputTurns,
        system_instruction: systemInstruction,
        store: false,
        stream: true
      });

      let emittedAny = false;
      for await (const event of stream) {
        if (abortController.signal.aborted || res.writableEnded) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          emittedAny = true;
          writeEvent({ delta: event.delta.text });
        }
      }

      if (!emittedAny && !res.writableEnded) {
        writeEvent({ error: 'The AI Advisor returned an empty response. Please try again.' });
      } else {
        writeEvent({ done: true, model: advisorModel });
      }
      if (!res.writableEnded) res.end();
    } catch (error) {
      const formatted = formatAdvisorUpstreamError(error);
      console.error('Gemini AI Advisor stream error:', formatted.status, error?.message || error);
      writeEvent({ error: formatted.error, errorCode: formatted.errorCode });
      if (!res.writableEnded) res.end();
    } finally {
      clearTimeout(timeoutTimer);
      req.off('close', onClientClose);
    }
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: advisorModel,
      input: inputTurns,
      system_instruction: systemInstruction,
      store: false
    });

    const replyText = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
    if (!replyText) {
      res.status(502).json({ error: 'The AI Advisor returned an empty response. Please try asking again.' });
      return;
    }

    res.json({
      reply: replyText,
      model: advisorModel,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    const formatted = formatAdvisorUpstreamError(error);
    console.error('Gemini AI Advisor error:', formatted.status, error?.message || error);
    res.status(formatted.status).json({
      ...(formatted.errorCode ? { errorCode: formatted.errorCode } : {}),
      error: formatted.error
    });
  } finally {
    clearTimeout(timeoutTimer);
    req.off('close', onClientClose);
  }
});

app.get('/vendor/jspdf.umd.min.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'jspdf', 'dist', 'jspdf.umd.min.js'));
});

app.get('/vendor/jspdf.plugin.autotable.min.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'jspdf-autotable', 'dist', 'jspdf.plugin.autotable.min.js'));
});

app.get('/vendor/zxing.min.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', '@zxing', 'library', 'umd', 'index.min.js'));
});

app.use(express.static(path.join(__dirname, 'public')));

app.use(express.static(staticDir, {
  extensions: ['html']
}));

app.get('/', (_req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
