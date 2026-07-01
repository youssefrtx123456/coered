const crypto = require('node:crypto');

const config = {
  publicUrl: trimSlash(process.env.PUBLIC_URL || process.env.URL || ''),
  sessionSecret: process.env.SESSION_SECRET || 'dev_secret_change_me',
  adminPassword: process.env.ADMIN_PASSWORD || 'yours67',
  adminUserIds: csv(process.env.ADMIN_USER_IDS),
  discordClientId: process.env.DISCORD_CLIENT_ID || '',
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET || '',
  discordRedirectUri: process.env.DISCORD_REDIRECT_URI || `${trimSlash(process.env.PUBLIC_URL || process.env.URL || '')}/auth/discord/callback`,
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

exports.handler = async (event) => {
  try {
    if (event.httpMethod === 'OPTIONS') return response(204, {});

    const route = normalizeRoute(event.path);

    if (route === '/api/bootstrap' && event.httpMethod === 'GET') {
      const session = getSession(event);
      const plans = await getPlans();
      return response(200, {
        ok: true,
        brandName: config.brandName,
        supportUrl: config.supportUrl,
        plans,
        session: publicSession(session),
        botApiConfigured: Boolean(config.botApiUrl && config.botApiKey),
        discordConfigured: Boolean(config.discordClientId && config.discordClientSecret)
      });
    }

    if (route === '/api/admin/login' && event.httpMethod === 'POST') {
      const body = readJson(event);
      if (String(body.password || '') !== config.adminPassword) return response(401, { ok: false, error: 'كلمة السر غير صحيحة' });
      const session = createSession({ role: 'admin', userId: 'admin', username: 'Admin', source: 'password' });
      return response(200, { ok: true, session: publicSession(session) }, { 'Set-Cookie': sessionCookie(session) });
    }

    if ((route === '/api/logout' || route === '/logout') && event.httpMethod === 'POST') {
      return response(200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
    }

    if (route === '/logout' && event.httpMethod === 'GET') {
      return redirect('/', { 'Set-Cookie': clearSessionCookie() });
    }

    if (route === '/auth/discord/start' && event.httpMethod === 'GET') {
      return discordStart();
    }

    if (route === '/auth/discord/callback' && event.httpMethod === 'GET') {
      return discordCallback(event);
    }

    if (route === '/api/member/dashboard' && event.httpMethod === 'GET') {
      const session = requireMember(event);
      if (session.role === 'admin') return response(200, { ok: true, user: session, userPlan: { name: 'admin', limit: 'Infinity' }, bots: [] });
      const data = await botApi('/internal/me', { method: 'GET', userId: session.userId });
      return response(200, data);
    }

    if (route === '/api/member/create-bot' && event.httpMethod === 'POST') {
      const session = requireMember(event);
      const data = await botApi('/internal/bots', { method: 'POST', userId: session.userId, body: readJson(event) });
      return response(200, data);
    }

    if (route === '/api/member/bot-action' && event.httpMethod === 'POST') {
      const session = requireMember(event);
      const data = await botApi('/internal/bots/action', { method: 'POST', userId: session.userId, body: readJson(event) });
      return response(200, data);
    }

    if (route === '/api/member/update-token' && event.httpMethod === 'POST') {
      const session = requireMember(event);
      const data = await botApi('/internal/bots/token', { method: 'POST', userId: session.userId, body: readJson(event) });
      return response(200, data);
    }

    if (route === '/api/member/purchase' && event.httpMethod === 'POST') {
      const session = requireMember(event);
      const data = await botApi('/internal/purchase', { method: 'POST', userId: session.userId, body: readJson(event) });
      return response(200, data);
    }

    if (route === '/api/admin/overview' && event.httpMethod === 'GET') {
      requireAdmin(event);
      const data = await botApi('/internal/admin/overview', { method: 'GET', userId: getAdminUserId(event) });
      return response(200, data);
    }

    if (route === '/api/admin/bot-action' && event.httpMethod === 'POST') {
      requireAdmin(event);
      const data = await botApi('/internal/admin/bot-action', { method: 'POST', userId: getAdminUserId(event), body: readJson(event) });
      return response(200, data);
    }

    if (route === '/api/admin/settings' && event.httpMethod === 'POST') {
      requireAdmin(event);
      const data = await botApi('/internal/admin/settings', { method: 'POST', userId: getAdminUserId(event), body: readJson(event) });
      return response(200, data);
    }

    return response(404, { ok: false, error: 'API route not found' });
  } catch (error) {
    return response(error.status || 500, { ok: false, error: error.message || 'Server error' });
  }
};

function discordStart() {
  if (!config.discordClientId || !config.discordClientSecret) return redirect('/?oauth=missing');
  const state = signData({ nonce: crypto.randomBytes(16).toString('hex'), createdAt: Date.now() }, 10 * 60 * 1000);
  const params = new URLSearchParams({
    client_id: config.discordClientId,
    redirect_uri: config.discordRedirectUri,
    response_type: 'code',
    scope: 'identify',
    state
  });
  return redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
}

async function discordCallback(event) {
  const params = event.queryStringParameters || {};
  if (!params.code || !verifyData(params.state)) return redirect('/?oauth=invalid');

  const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.discordClientId,
      client_secret: config.discordClientSecret,
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: config.discordRedirectUri
    })
  });
  if (!tokenRes.ok) return redirect('/?oauth=token_failed');
  const token = await tokenRes.json();
  const meRes = await fetch('https://discord.com/api/users/@me', {
    headers: { authorization: `Bearer ${token.access_token}` }
  });
  if (!meRes.ok) return redirect('/?oauth=user_failed');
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

  return redirect('/', { 'Set-Cookie': sessionCookie(session) });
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

  const apiResponse = await fetch(`${config.botApiUrl}${route}`, {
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
  const data = await apiResponse.json().catch(() => ({ ok: false, error: 'Bad Bot API response' }));
  if (!apiResponse.ok || data.ok === false) {
    if (optional) return null;
    const error = new Error(data.error || 'Bot API request failed');
    error.status = apiResponse.status || 500;
    throw error;
  }
  return data;
}

function createSession(data) {
  return { createdAt: Date.now(), ...data };
}

function getSession(event) {
  const cookie = parseCookie(event.headers.cookie || event.headers.Cookie || '');
  return verifyData(cookie.zaw_web_session, 24 * 60 * 60 * 1000);
}

function requireMember(event) {
  const session = getSession(event);
  if (!session) {
    const error = new Error('Login required');
    error.status = 401;
    throw error;
  }
  return session;
}

function requireAdmin(event) {
  const session = requireMember(event);
  if (session.role !== 'admin') {
    const error = new Error('Admin only');
    error.status = 403;
    throw error;
  }
  return session;
}

function getAdminUserId(event) {
  const session = requireAdmin(event);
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

function sessionCookie(session) {
  return cookieHeader('zaw_web_session', signData(session, 24 * 60 * 60 * 1000), 86400);
}

function clearSessionCookie() {
  return cookieHeader('zaw_web_session', '', 0);
}

function cookieHeader(name, value, maxAge) {
  const secure = config.publicUrl.startsWith('https://') ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function signData(data) {
  const payload = base64url(JSON.stringify(data));
  const signature = hmac(payload);
  return `${payload}.${signature}`;
}

function verifyData(token, maxAgeMs = 24 * 60 * 60 * 1000) {
  if (!token || !String(token).includes('.')) return null;
  const [payload, signature] = String(token).split('.');
  if (!safeEqual(signature, hmac(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.createdAt || Date.now() - data.createdAt > maxAgeMs) return null;
    return data;
  } catch {
    return null;
  }
}

function hmac(value) {
  return crypto.createHmac('sha256', config.sessionSecret).update(value).digest('base64url');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readJson(event) {
  if (!event.body) return {};
  const body = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  return JSON.parse(body || '{}');
}

function response(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': config.publicUrl || '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      ...headers
    },
    body: statusCode === 204 ? '' : JSON.stringify(body)
  };
}

function redirect(location, headers = {}) {
  return {
    statusCode: 302,
    headers: { location, ...headers },
    body: ''
  };
}

function normalizeRoute(path) {
  let route = String(path || '');
  route = route.replace('/.netlify/functions/api', '');
  if (route.startsWith('/auth/discord/')) return route;
  if (route === '/logout') return route;
  if (!route.startsWith('/api/')) route = `/api${route.startsWith('/') ? route : `/${route}`}`;
  return route;
}

function parseCookie(cookie) {
  return Object.fromEntries(String(cookie).split(';').map((item) => item.trim()).filter(Boolean).map((item) => {
    const index = item.indexOf('=');
    return [item.slice(0, index), decodeURIComponent(item.slice(index + 1))];
  }));
}

function csv(value) {
  return String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
}

function trimSlash(value) {
  return String(value || '').replace(/\/$/, '');
}

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}
