import express from 'express';
import path from 'path';
import dns from 'node:dns/promises';
import { fileURLToPath } from 'url';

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

app.use(express.json({ limit: '16kb' }));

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

app.post('/api/auth/verify-email', async (req, res) => {
  const rawEmail = req.body && typeof req.body.email === 'string' ? req.body.email : '';
  const email = rawEmail.trim().toLowerCase();

  if (!email || email.length > 254 || email.includes('..') || !SERVER_EMAIL_REGEX.test(email)) {
    res.status(400).json({ valid: false, message: 'Please enter a valid email address (for example, name@gmail.com).' });
    return;
  }

  const [localPart, domain] = email.split('@');
  const labels = domain.split('.');
  const tld = labels[labels.length - 1] || '';
  const sld = labels[labels.length - 2] || '';

  if (SERVER_RESERVED_TLDS.has(tld) || /(.)\1{2,}/.test(tld)) {
    res.status(400).json({ valid: false, message: `The domain "${domain}" is not a valid public email domain.` });
    return;
  }
  if (SERVER_TYPO_DOMAINS[domain]) {
    res.status(400).json({ valid: false, message: `Invalid email provider "${domain}". Did you mean "${SERVER_TYPO_DOMAINS[domain]}"?` });
    return;
  }
  for (const blocked of SERVER_DISPOSABLE_DOMAINS) {
    if (domain === blocked || domain.endsWith(`.${blocked}`)) {
      res.status(400).json({ valid: false, message: `Disposable or temporary email domains ("${domain}") are blocked. Please use a real email account.` });
      return;
    }
  }
  if (!SERVER_KNOWN_PROVIDERS.has(domain)) {
    if (sld.length < 2 || /^\d+$/.test(sld) || FAKE_SLDS.has(sld) || /(tempmail|throwaway|disposable|fakemail|mailinator|yopmail)/i.test(domain)) {
      res.status(400).json({ valid: false, message: `Please use a real email provider (such as Gmail, Outlook, Yahoo, iCloud) or a verified company domain.` });
      return;
    }
  }

  const localError = validateLocalUsernameRules(localPart, domain);
  if (localError) {
    res.status(400).json({ valid: false, message: localError });
    return;
  }

  if (!SERVER_KNOWN_PROVIDERS.has(domain)) {
    const mxResult = await resolveDomainHasMx(domain);
    if (!mxResult.exists) {
      res.status(400).json({
        valid: false,
        message: mxResult.transient
          ? `Could not verify active mail servers for "${domain}". Please check your domain spelling or use a real Gmail/Outlook account.`
          : `The email domain "${domain}" does not exist or has no active mail servers to receive real emails.`
      });
      return;
    }
  }

  res.json({ valid: true, email, domain });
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

app.get('/vendor/jspdf.umd.min.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'jspdf', 'dist', 'jspdf.umd.min.js'));
});

app.get('/vendor/jspdf.plugin.autotable.min.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'jspdf-autotable', 'dist', 'jspdf.plugin.autotable.min.js'));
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
