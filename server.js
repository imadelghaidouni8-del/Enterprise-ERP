import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const staticDir = path.join(__dirname, 'Nouveau dossier');

app.get('/config.js', (_req, res) => {
  res.type('application/javascript');
  const viteUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const viteKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
  const config = {
    VITE_SUPABASE_URL: viteUrl,
    VITE_SUPABASE_ANON_KEY: viteKey,
    SUPABASE_URL: process.env.SUPABASE_URL || viteUrl,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || viteKey,
    supabaseUrl: viteUrl,
    supabaseAnonKey: viteKey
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
