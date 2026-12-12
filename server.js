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

app.get('/config.js', (_req, res) => {
  res.type('application/javascript');
  const resolvedUrl = pickValidSupabaseUrl([
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_URL
  ]);
  const resolvedKey =
    (typeof process.env.VITE_SUPABASE_ANON_KEY === 'string' && process.env.VITE_SUPABASE_ANON_KEY.trim()) ||
    (typeof process.env.SUPABASE_ANON_KEY === 'string' && process.env.SUPABASE_ANON_KEY.trim()) ||
    '';
  const config = {
    VITE_SUPABASE_URL: resolvedUrl,
    VITE_SUPABASE_ANON_KEY: resolvedKey,
    SUPABASE_URL: resolvedUrl,
    SUPABASE_ANON_KEY: resolvedKey,
    supabaseUrl: resolvedUrl,
    supabaseAnonKey: resolvedKey
  };
  res.send(`window.__ERP_CONFIG__ = ${JSON.stringify(config)};`);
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
