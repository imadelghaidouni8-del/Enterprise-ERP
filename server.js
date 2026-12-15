import express from 'express';
import path from 'path';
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

app.use(express.json());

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
