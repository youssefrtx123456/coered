const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

loadEnv();

const rootDir = __dirname;
const publicDir = path.join(rootDir, 'public');
const sessions = new Map();
const oauthStates = new Map();

const config = {
  port: Number(process.env.PORT || 3000),
  publicUrl: trimSlash(process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`),
  sessionSecret: process.env.SESSION_SECRET || 'dev_secret_change_me',
  adminPassword: process.env.ADMIN_PASSWORD || 'yours67',
  adminUserIds: csv(process.env.ADMIN_USER_IDS),
  discordClientId: process.env.DISCORD_CLIENT_ID || '',
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET || '',
  discordRedirectUri: process.env.DISCORD_REDIRECT_URI || `${trimSlash(process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`)}/auth/discord/callback`,
  botApiUrl: trimSlash(process.env.BOT_API_URL || ''),
  botApiKey: process.env.BOT_API_KEY || '',
  brandName: process.env.BRAND_NAME || 'ZAW Ultimate',
  supportUrl: process.env.SUPPORT_URL || '#'
};

const localPlans = [
  { id: 'free', name: 'Free', price: 0, limit: 2, days: 30, badge: 'Starter', tone: 'cyan', features: ['2 hosted bots', 'Basic templates', 'Community support', 'Public dashboard access'] },
  { id: 'vip', name: 'VIP', price: 9, limit: 4, days: 30, badge: 'Popular', tone: 'pink', features: ['4 hosted bots', 'Priority restart', 'Template customization', 'Basic analytics'] },
  { id: 'pro', name: 'Pro', price: 19, limit: 8, days: 30, badge: 'Growth', tone: 'violet', features: ['8 hosted bots', 'Advanced tickets', 'AI support tools', 'Admin analytics'] },
  { id: 'elite', name: 'Elite', price: 39, limit: 15, days: 30, badge: 'Power', tone: 'gold', features: ['15 hosted bots', 'Premium logs', 'Custom ticket flows', 'Fast support'] },
  { id: 'creator', name: 'Creator', price: 49, limit: 20, days: 30, badge: 'New', tone: 'green', features: ['20 hosted bots', 'Creator branding', 'Auto restart priority', 'Template presets'] },
  { id: 'partner', name: 'Partner', price: 59, limit: 30, days: 30, badge: 'Scale', tone: 'blue', features: ['30 hosted bots', 'Team admin panel', 'White-label footer', 'Priority queue'] },
  { id: 'ultimate', name: 'Ultimate', price: 79, limit: 50, days: 30, badge: 'Max', tone: 'red', features: ['50 hosted bots', 'Advanced AI tools', 'Deep admin logs', 'Premium dashboards'] },
  { id: 'enterprise', name: 'Enterprise', price: 129, limit: 100, days: 30, badge: 'Business', tone: 'silver', features: ['100 hosted bots', 'SLA workflow', 'Dedicated settings review', 'Multi-admin access'] },
  { id: 'legend', name: 'Legend', price: 199, limit: 200, days: 30, badge: 'Legendary', tone: 'orange', features: ['200 hosted bots', 'Highest restart priority', 'Full analytics', 'Custom launch support'] },
  { id: 've3ron', name: 'Ve3ron', price: 0, limit: 'Infinity', days: 0, badge: 'Owner', tone: 'black', features: ['Unlimited bots', 'Full admin control', 'Internal access', 'Owner tools'] }
];

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'OPTIONS') return sendJson(res, 204, {});
    if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
    if (url.pathname === '/auth/discord/start') return discordStart(res);
    if (url.pathname === '/auth/discord/callback') return discordCallback(req, res, url);
    if (url.pathname === '/logout') {
      const session = getSession(req);
      if (session) sessions.delete(session.id);
      return redirect(res, '/');
    }

    return serveStatic(req, res, url);
  } catch (error) {
    return sendJson(res, error.status || 500, { ok: false, error: error.message || 'Server error' });
  }
});

server.listen(config.port, () => {
  console.log(`${config.brandName} website running on ${config.publicUrl}`);
});

async function handleApi(req, res, url) {
  if (url.pathname === '/api/bootstrap' && req.method === 'GET') {
    const session = getSession(req);
    const plans = await getPlans();
    return sendJson(res, 200, {
      ok: true,
      brandName: config.brandName,
      supportUrl: config.supportUrl,
      plans,
      session: publicSession(session),
      botApiConfigured: Boolean(config.botApiUrl && config.botApiKey),
      discordConfigured: Boolean(config.discordClientId && config.discordClientSecret)
    });
  }

  if (url.pathname === '/api/admin/login' && req.method === 'POST') {
    const body = await readJson(req);
    if (String(body.password || '') !== config.adminPassword) return sendJson(res, 401, { ok: false, error: 'كلمة السر غير صحيحة' });
    const session = createSession({ role: 'admin', userId: 'admin', username: 'Admin', source: 'password' });
    setCookie(res, session.id);
    return sendJson(res, 200, { ok: true, session: publicSession(session) });
  }

  if (url.pathname === '/api/logout' && req.method === 'POST') {
    const session = getSession(req);
    if (session) sessions.delete(session.id);
    clearCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  if (url.pathname === '/api/member/dashboard' && req.method === 'GET') {
    const session = requireMember(req);
    if (session.role === 'admin') return sendJson(res, 200, { ok: true, user: session, userPlan: { name: 'admin', limit: 'Infinity' }, bots: [] });
    const data = await botApi('/internal/me', { method: 'GET', userId: session.userId });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/member/create-bot' && req.method === 'POST') {
    const session = requireMember(req);
    const body = await readJson(req);
    const data = await botApi('/internal/bots', { method: 'POST', userId: session.userId, body });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/member/bot-action' && req.method === 'POST') {
    const session = requireMember(req);
    const body = await readJson(req);
    const data = await botApi('/internal/bots/action', { method: 'POST', userId: session.userId, body });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/member/update-token' && req.method === 'POST') {
    const session = requireMember(req);
    const body = await readJson(req);
    const data = await botApi('/internal/bots/token', { method: 'POST', userId: session.userId, body });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/member/purchase' && req.method === 'POST') {
    const session = requireMember(req);
    const body = await readJson(req);
    const data = await botApi('/internal/purchase', { method: 'POST', userId: session.userId, body });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/admin/overview' && req.method === 'GET') {
    requireAdmin(req);
    const userId = getAdminUserId(req);
    const data = await botApi('/internal/admin/overview', { method: 'GET', userId });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/admin/bot-action' && req.method === 'POST') {
    requireAdmin(req);
    const body = await readJson(req);
    const data = await botApi('/internal/admin/bot-action', { method: 'POST', userId: getAdminUserId(req), body });
    return sendJson(res, 200, data);
  }

  if (url.pathname === '/api/admin/settings' && req.method === 'POST') {
    requireAdmin(req);
    const body = await readJson(req);
    const data = await botApi('/internal/admin/settings', { method: 'POST', userId: getAdminUserId(req), body });
    return sendJson(res, 200, data);
  }

  return sendJson(res, 404, { ok: false, error: 'API route not found' });
}

function discordStart(res) {
  if (!config.discordClientId || !config.discordClientSecret) return redirect(res, '/?oauth=missing');
  const state = crypto.randomBytes(18).toString('hex');
  oauthStates.set(state, Date.now());
  const params = new URLSearchParams({
    client_id: config.discordClientId,
    redirect_uri: config.discordRedirectUri,
    response_type: 'code',
    scope: 'identify',
    state
  });
  return redirect(res, `https://discord.com/oauth2/authorize?${params.toString()}`, false);
}

async function discordCallback(req, res, url) {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state || !oauthStates.has(state)) return redirect(res, '/?oauth=invalid');
  oauthStates.delete(state);

  const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.discordClientId,
      client_secret: config.discordClientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.discordRedirectUri
    })
  });
  if (!tokenRes.ok) return redirect(res, '/?oauth=token_failed');
  const token = await tokenRes.json();
  const meRes = await fetch('https://discord.com/api/users/@me', {
    headers: { authorization: `Bearer ${token.access_token}` }
  });
  if (!meRes.ok) return redirect(res, '/?oauth=user_failed');
  const me = await meRes.json();
  const isAdmin = config.adminUserIds.includes(String(me.id));
  const session = createSession({
    role: isAdmin ? 'admin' : 'member',
    userId: me.id,
    username: me.username,
    globalName: me.global_name || '',
    avatar: me.avatar || '',
    source: 'discord'
  });
  setCookie(res, session.id);

  await botApi('/internal/session', {
    method: 'POST',
    userId: me.id,
    body: {
      userId: me.id,
      username: me.username,
      globalName: me.global_name || '',
      avatar: me.avatar || '',
      loginProvider: 'discord'
    },
    optional: true
  });

  return redirect(res, '/');
}

async function getPlans() {
  const data = await botApi('/public/plans', { method: 'GET', optional: true });
  return data?.plans?.length ? data.plans : localPlans;
}

async function botApi(route, { method = 'GET', userId, body, optional = false } = {}) {
  if (!config.botApiUrl || !config.botApiKey) {
    if (optional) return null;
    const error = new Error('BOT_API_URL و BOT_API_KEY غير مضبوطين في إعدادات الموقع.');
    error.status = 503;
    throw error;
  }

  const response = await fetch(`${config.botApiUrl}${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.botApiKey,
      ...(userId ? { 'x-user-id': String(userId) } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  }).catch((error) => {
    const next = new Error(`Bot API غير متاح: ${error.message}`);
    next.status = 503;
    throw next;
  });
  const data = await response.json().catch(() => ({ ok: false, error: 'Bad Bot API response' }));
  if (!response.ok || data.ok === false) {
    if (optional) return null;
    const error = new Error(data.error || 'Bot API request failed');
    error.status = response.status || 500;
    throw error;
  }
  return data;
}

function createSession(data) {
  const session = { id: crypto.randomUUID(), createdAt: Date.now(), ...data };
  sessions.set(session.id, session);
  return session;
}

function getSession(req) {
  const sid = parseCookie(req.headers.cookie || '').zaw_web_session;
  if (!sid) return null;
  const session = sessions.get(sid);
  if (!session) return null;
  if (Date.now() - session.createdAt > 1000 * 60 * 60 * 24) {
    sessions.delete(sid);
    return null;
  }
  return session;
}

function requireMember(req) {
  const session = getSession(req);
  if (!session) {
    const error = new Error('Login required');
    error.status = 401;
    throw error;
  }
  return session;
}

function requireAdmin(req) {
  const session = requireMember(req);
  if (session.role !== 'admin') {
    const error = new Error('Admin only');
    error.status = 403;
    throw error;
  }
  return session;
}

function getAdminUserId(req) {
  const session = requireAdmin(req);
  if (session.userId && /^\d{10,25}$/.test(String(session.userId))) return session.userId;
  return config.adminUserIds[0] || '1438637247577587783';
}

function publicSession(session) {
  if (!session) return null;
  return {
    role: session.role,
    userId: session.userId,
    username: session.username,
    globalName: session.globalName,
    avatar: session.avatar,
    source: session.source
  };
}

function serveStatic(req, res, url) {
  const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = path.normalize(path.join(publicDir, pathname));
  if (!file.startsWith(publicDir)) return sendText(res, 403, 'Forbidden');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return sendText(res, 404, 'Not found');
  res.writeHead(200, { 'content-type': contentType(file) });
  fs.createReadStream(file).pipe(res);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) req.destroy();
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch (error) { reject(error); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, code, data) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': config.publicUrl,
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS'
  });
  res.end(code === 204 ? '' : JSON.stringify(data));
}

function sendText(res, code, text) {
  res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function redirect(res, to, sameSite = true) {
  res.writeHead(302, { location: to, ...(sameSite ? {} : {}) });
  res.end();
}

function setCookie(res, sessionId) {
  res.setHeader('Set-Cookie', `zaw_web_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', 'zaw_web_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
}

function parseCookie(cookie) {
  return Object.fromEntries(String(cookie).split(';').map((item) => item.trim()).filter(Boolean).map((item) => {
    const index = item.indexOf('=');
    return [item.slice(0, index), decodeURIComponent(item.slice(index + 1))];
  }));
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon'
  }[ext] || 'application/octet-stream';
}

function csv(value) {
  return String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
}

function trimSlash(value) {
  return String(value || '').replace(/\/$/, '');
}

function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const index = clean.indexOf('=');
    if (index === -1) continue;
    const key = clean.slice(0, index).trim();
    const value = clean.slice(index + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}
