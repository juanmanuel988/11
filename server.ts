import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const COOKIE_NAME = 'biblioarca_dbx_sid';

interface DropboxSession {
  accessToken: string;
  accountName: string;
  accountEmail: string;
  createdAt: number;
}

const dropboxSessions = new Map<string, DropboxSession>();
const pendingStates = new Map<string, number>();

function getBaseUrl(req: express.Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && !appUrl.includes('MY_APP_URL')) {
    return appUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getCallbackUrl(req: express.Request): string {
  return `${getBaseUrl(req)}/auth/dropbox/callback`;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function getDropboxSession(req: express.Request): DropboxSession | null {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[COOKIE_NAME];
  if (!sid) return null;
  return dropboxSessions.get(sid) || null;
}

function isDropboxConfigured(): boolean {
  return Boolean(process.env.DROPBOX_CLIENT_ID?.trim() && process.env.DROPBOX_CLIENT_SECRET?.trim());
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '50mb' }));
  app.use(express.raw({ type: 'application/octet-stream', limit: '50mb' }));

  app.get('/api/dropbox/status', (req, res) => {
    const configured = isDropboxConfigured();
    const session = getDropboxSession(req);
    const callbackUrl = getCallbackUrl(req);
    res.json({
      configured,
      connected: Boolean(session),
      account: session
        ? {
            name: session.accountName,
            email: session.accountEmail,
          }
        : null,
      callbackUrl,
    });
  });

  app.get('/api/dropbox/auth-url', (req, res) => {
    if (!isDropboxConfigured()) {
      res.status(400).json({
        error: 'Dropbox no está configurado en el servidor (faltan DROPBOX_CLIENT_ID y DROPBOX_CLIENT_SECRET).',
        callbackUrl: getCallbackUrl(req),
      });
      return;
    }

    const state = crypto.randomBytes(16).toString('hex');
    pendingStates.set(state, Date.now());
    for (const [key, ts] of pendingStates.entries()) {
      if (Date.now() - ts > 10 * 60 * 1000) {
        pendingStates.delete(key);
      }
    }

    const redirectUri = getCallbackUrl(req);
    const params = new URLSearchParams({
      client_id: process.env.DROPBOX_CLIENT_ID!.trim(),
      response_type: 'code',
      redirect_uri: redirectUri,
      token_access_type: 'offline',
      state,
    });

    res.json({
      url: `https://www.dropbox.com/oauth2/authorize?${params.toString()}`,
      redirectUri,
    });
  });

  const handleDropboxCallback = async (req: express.Request, res: express.Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';

    if (errorParam || !code) {
      res.status(400).send(`
        <html><body style="font-family:sans-serif;padding:24px;">
          <p>No se pudo completar la conexión con Dropbox.</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'DROPBOX_OAUTH_ERROR', error: ${JSON.stringify(errorParam || 'missing_code')} }, '*');
              window.close();
            }
          </script>
        </body></html>
      `);
      return;
    }

    if (!state || !pendingStates.has(state)) {
      res.status(400).send('Estado de autenticación inválido o expirado.');
      return;
    }
    pendingStates.delete(state);

    if (!isDropboxConfigured()) {
      res.status(500).send('Faltan credenciales de Dropbox en el servidor.');
      return;
    }

    try {
      const redirectUri = getCallbackUrl(req);
      const tokenBody = new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
        client_id: process.env.DROPBOX_CLIENT_ID!.trim(),
        client_secret: process.env.DROPBOX_CLIENT_SECRET!.trim(),
      });

      const tokenRes = await fetch('https://api.dropboxapi.com/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      });

      if (!tokenRes.ok) {
        const text = await tokenRes.text();
        throw new Error(`Dropbox token error: ${text}`);
      }

      const tokenData = (await tokenRes.json()) as { access_token: string };
      let accountName = 'Cuenta de Dropbox';
      let accountEmail = '';

      const userRes = await fetch('https://api.dropboxapi.com/2/users/get_current_account', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      });
      if (userRes.ok) {
        const userJson = (await userRes.json()) as {
          name?: { display_name?: string };
          email?: string;
        };
        accountName = userJson.name?.display_name || accountName;
        accountEmail = userJson.email || '';
      }

      const sid = crypto.randomBytes(24).toString('hex');
      dropboxSessions.set(sid, {
        accessToken: tokenData.access_token,
        accountName,
        accountEmail,
        createdAt: Date.now(),
      });

      res.cookie(COOKIE_NAME, sid, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.send(`
        <html>
          <body style="font-family:sans-serif;padding:24px;color:#18181b;">
            <p>Conexión con Dropbox completada. Esta ventana se cerrará automáticamente.</p>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'DROPBOX_OAUTH_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
          </body>
        </html>
      `);
    } catch (err) {
      console.error('Dropbox OAuth callback error:', err);
      res.status(500).send(`
        <html><body style="font-family:sans-serif;padding:24px;">
          <p>Error al autenticar con Dropbox.</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'DROPBOX_OAUTH_ERROR', error: 'token_exchange_failed' }, '*');
              window.close();
            }
          </script>
        </body></html>
      `);
    }
  };

  app.get(['/auth/dropbox/callback', '/auth/dropbox/callback/'], handleDropboxCallback);

  app.post('/api/dropbox/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[COOKIE_NAME];
    if (sid) {
      dropboxSessions.delete(sid);
    }
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    res.json({ ok: true });
  });

  app.get('/api/dropbox/space', async (req, res) => {
    const session = getDropboxSession(req);
    if (!session) {
      res.status(401).json({ error: 'No hay una sesión activa de Dropbox.' });
      return;
    }
    try {
      const spaceRes = await fetch('https://api.dropboxapi.com/2/users/get_space_usage', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });
      const data = await spaceRes.json();
      if (!spaceRes.ok) {
        res.status(spaceRes.status).json(data);
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/dropbox/files', async (req, res) => {
    const session = getDropboxSession(req);
    if (!session) {
      res.status(401).json({ error: 'No hay una sesión activa de Dropbox.' });
      return;
    }
    const folderPath = typeof req.query.path === 'string' ? req.query.path : '';
    try {
      const listRes = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          path: folderPath,
          recursive: false,
          include_deleted: false,
          limit: 100,
        }),
      });
      const data = await listRes.json();
      if (!listRes.ok) {
        res.status(listRes.status).json(data);
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/dropbox/upload', async (req, res) => {
    const session = getDropboxSession(req);
    if (!session) {
      res.status(401).json({ error: 'No hay una sesión activa de Dropbox.' });
      return;
    }

    const { dropboxPath, base64Content } = req.body as {
      dropboxPath?: string;
      base64Content?: string;
    };

    if (!dropboxPath || typeof base64Content !== 'string') {
      res.status(400).json({ error: 'Faltan parámetros dropboxPath o base64Content.' });
      return;
    }

    try {
      const normalizedPath = dropboxPath.startsWith('/') ? dropboxPath : `/${dropboxPath}`;
      const buffer = Buffer.from(base64Content, 'base64');

      const uploadRes = await fetch('https://content.dropboxapi.com/2/files/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/octet-stream',
          'Dropbox-API-Arg': JSON.stringify({
            path: normalizedPath,
            mode: 'overwrite',
            autorename: true,
            mute: false,
          }),
        },
        body: buffer,
      });

      const data = await uploadRes.json();
      if (!uploadRes.ok) {
        res.status(uploadRes.status).json(data);
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/dropbox/delete', async (req, res) => {
    const session = getDropboxSession(req);
    if (!session) {
      res.status(401).json({ error: 'No hay una sesión activa de Dropbox.' });
      return;
    }
    const { path: targetPath } = req.body as { path?: string };
    if (!targetPath) {
      res.status(400).json({ error: 'Falta la ruta del archivo a eliminar.' });
      return;
    }
    try {
      const delRes = await fetch('https://api.dropboxapi.com/2/files/delete_v2', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path: targetPath }),
      });
      const data = await delRes.json();
      if (!delRes.ok) {
        res.status(delRes.status).json(data);
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BiblioArca server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BiblioArca server:', err);
  process.exit(1);
});
