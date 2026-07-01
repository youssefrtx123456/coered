const state = {
  session: null,
  plans: [],
  overview: null,
  member: null,
  supportUrl: '',
  activeAdminTab: 'bots'
};

const $ = (id) => document.getElementById(id);

document.addEventListener('DOMContentLoaded', () => {
$('discordLoginBtn').addEventListener('click', () => {
location.href =
"https://discord.com/oauth2/authorize?client_id=1521240132815028366&response_type=code&redirect_uri=https%3A%2F%2Fcoere-host.netlify.app%2Fauth%2Fdiscord%2Fcallback&scope=identify";;
});
  $('logoutBtn').addEventListener('click', logout);
  loadBootstrap();
});

async function loadBootstrap() {
  const data = await api('/api/bootstrap');
  document.title = `${data.brandName} Dashboard`;
  $('supportLink').href = data.supportUrl || '#';
  state.supportUrl = data.supportUrl || '';
  state.session = data.session;
  state.plans = data.plans || [];
  renderPlans();
  renderSession();
  writeConsole([
    `${data.brandName} dashboard online`,
    `Bot API: ${data.botApiConfigured ? 'connected/configured' : 'not configured'}`,
    `Discord OAuth: ${data.discordConfigured ? 'ready' : 'missing keys'}`,
    state.session ? `Session: ${state.session.role}` : 'Session: guest'
  ]);
  if (state.session?.role === 'admin') await loadAdmin();
  if (state.session?.role === 'member') await loadMember();
}

async function adminLogin() {
  $('adminLoginMsg').textContent = 'جاري الدخول...';
  try {
    const data = await api('/api/admin/login', { password: $('adminPassword').value });
    state.session = data.session;
    $('adminLoginMsg').textContent = '';
    renderSession();
    await loadAdmin();
    toast('تم دخول الأدمن بنجاح');
  } catch (error) {
    $('adminLoginMsg').textContent = error.message;
  }
}

async function logout() {
  await api('/api/logout', {});
  state.session = null;
  state.overview = null;
  state.member = null;
  renderSession();
  toast('تم تسجيل الخروج');
}

async function loadPlans() {
  const data = await api('/api/bootstrap');
  state.plans = data.plans || [];
  renderPlans();
  toast('تم تحديث الرتب');
}

async function loadAdmin() {
  try {
    state.overview = await api('/api/admin/overview');
    renderAdmin();
    updateStats(state.overview.stats);
  } catch (error) {
    toast(error.message);
  }
}

async function loadMember() {
  try {
    state.member = await api('/api/member/dashboard');
    renderMember();
  } catch (error) {
    toast(error.message);
  }
}

function renderSession() {
  const session = state.session;
  $('guestPanel').classList.toggle('hidden', Boolean(session));
  $('adminPanel').classList.toggle('hidden', session?.role !== 'admin');
  $('memberPanel').classList.toggle('hidden', session?.role !== 'member');
  $('logoutBtn').classList.toggle('hidden', !session);
  $('discordLoginBtn').classList.toggle('hidden', Boolean(session));
  $('adminOpenBtn').textContent = session?.role === 'admin' ? 'Admin Active' : 'Admin';
  $('dashboardTitle').textContent = session ? (session.role === 'admin' ? 'لوحة تحكم الأدمن' : 'لوحة العضو') : 'سجل دخولك للبدء';
  $('sessionPill').textContent = session ? `${session.role} / ${session.globalName || session.username || session.userId}` : 'Guest';
}

function renderPlans() {
  $('plansGrid').innerHTML = state.plans.map((plan) => `
    <article class="plan" data-tone="${escapeHtml(plan.tone || '')}">
      <span class="badge">${escapeHtml(plan.badge || plan.id)}</span>
      <h3>${escapeHtml(plan.name)}</h3>
      <p class="muted">${escapeHtml(plan.summary || 'رتبة بمميزات قوية ولوحة إدارة احترافية.')}</p>
      <ul>${(plan.features || []).map((feature) => `<li>${escapeHtml(feature)}</li>`).join('')}</ul>
      <button class="btn primary full" onclick="buyPlan('${escapeAttr(plan.id)}')">ادخل السيرفر للشراء</button>
    </article>
  `).join('');
}

async function buyPlan(planId) {
  if (!state.supportUrl) return toast('https://discord.gg/PnHAhsa7as');
  const plan = state.plans.find((item) => item.id === planId);
  if (plan) toast(`فتح صفحة شراء ${plan.name}`);
  window.open(state.supportUrl, '_blank', 'noopener,noreferrer');
}

function renderAdmin() {
  const stats = state.overview?.stats || {};
  $('mTotal').textContent = stats.total || 0;
  $('mRunning').textContent = stats.running || 0;
  $('mErrors').textContent = stats.errors || 0;
  $('mMemory').textContent = stats.memoryMb || 0;
  updateStats(stats);
  renderAdminBots();
  renderAdminLogs();
  renderAdminUsers();
  renderAdminSettings();
  switchAdminTab(state.activeAdminTab);
}

function renderAdminBots() {
  const bots = state.overview?.bots || [];
  $('adminBots').innerHTML = `
    <table class="table">
      <thead><tr><th>البوت</th><th>المالك</th><th>القالب</th><th>الحالة</th><th>الصحة</th><th>تحكم</th></tr></thead>
      <tbody>${bots.map((bot) => `
        <tr>
          <td><b>${escapeHtml(bot.name)}</b><br><span class="muted">${escapeHtml(bot.id)}</span></td>
          <td>${escapeHtml(bot.ownerTag || '-')}<br><span class="muted">${escapeHtml(bot.ownerId || '-')}</span></td>
          <td>${escapeHtml(bot.type)}</td>
          <td class="status-${escapeHtml(bot.status)}">${escapeHtml(bot.status)}</td>
          <td>${bot.heartbeat ? `${bot.heartbeat.ping}ms / ${bot.heartbeat.guilds} guilds / ${bot.heartbeat.memoryMb}MB` : '-'}</td>
          <td><div class="actions">
            <button class="btn primary mini" onclick="adminBotAction('${bot.id}','start')">Start</button>
            <button class="btn glass mini" onclick="adminBotAction('${bot.id}','restart')">Restart</button>
            <button class="btn ghost mini" onclick="adminBotAction('${bot.id}','stop')">Stop</button>
            <button class="btn danger mini" onclick="adminBotAction('${bot.id}','delete')">Delete</button>
            <button class="btn glass mini" onclick="openSettings('${bot.id}')">Settings</button>
          </div></td>
        </tr>`).join('')}</tbody>
    </table>`;
}

function renderAdminLogs() {
  const events = state.overview?.events || [];
  const failed = state.overview?.failedInputs || [];
  const purchases = state.overview?.purchases || [];
  $('adminLogs').innerHTML = `
    <h3>Admin Logs</h3>
    <table class="table"><tbody>${events.map((event) => `
      <tr><td><b>${escapeHtml(event.event)}</b><br><span class="muted">${new Date(event.createdAt).toLocaleString()}</span></td><td>${escapeHtml(JSON.stringify(event.details || {}).slice(0, 260))}</td></tr>
    `).join('')}</tbody></table>
    <h3>Failed Inputs</h3>
    <table class="table"><tbody>${failed.map((item) => `<tr><td>${escapeHtml(item.userId)}</td><td>${escapeHtml(item.reason)}</td><td>${new Date(item.createdAt).toLocaleString()}</td></tr>`).join('')}</tbody></table>
    <h3>Purchase Requests</h3>
    <table class="table"><tbody>${purchases.map((item) => `<tr><td>${escapeHtml(item.userId)}</td><td>${escapeHtml(item.planId)}</td><td>${escapeHtml(item.status)}</td><td>${new Date(item.createdAt).toLocaleString()}</td></tr>`).join('')}</tbody></table>`;
}

function renderAdminUsers() {
  const users = state.overview?.topUsers || [];
  $('adminUsers').innerHTML = `
    <h3>أكثر المستخدمين استخداما</h3>
    <table class="table"><thead><tr><th>المستخدم</th><th>ID</th><th>بوتات</th><th>محذوف</th></tr></thead><tbody>
      ${users.map((user) => `<tr><td>${escapeHtml(user.ownerTag || '-')}</td><td>${escapeHtml(user.ownerId)}</td><td>${user.bots}</td><td>${user.deleted}</td></tr>`).join('')}
    </tbody></table>`;
}

function renderAdminSettings() {
  const bots = state.overview?.bots || [];
  $('adminSettings').innerHTML = `
    <h3>Template Settings</h3>
    <p class="muted">اختر أي بوت من جدول البوتات واضغط Settings لتعديل إعداداته بصيغة JSON. مفيد للتكت، Temp Voice، AI FAQ، وقنوات اللوق.</p>
    <div class="cardsGrid">${bots.slice(0, 9).map((bot) => `<div class="botCard"><h3>${escapeHtml(bot.name)}</h3><p>${escapeHtml(bot.type)} / ${escapeHtml(bot.status)}</p><button class="btn glass full" onclick="openSettings('${bot.id}')">تعديل</button></div>`).join('')}</div>`;
}

function switchAdminTab(tab) {
  state.activeAdminTab = tab;
  for (const id of ['adminBots', 'adminLogs', 'adminUsers', 'adminSettings']) $(id).classList.add('hidden');
  $(`admin${capitalize(tab)}`).classList.remove('hidden');
  document.querySelectorAll('.dashboardTabs .tab').forEach((button) => button.classList.remove('active'));
  [...document.querySelectorAll('.dashboardTabs .tab')].find((button) => button.textContent.includes(tabLabel(tab)))?.classList.add('active');
}

async function adminBotAction(botId, action) {
  if (action === 'delete' && !confirm('هل تريد حذف هذا البوت نهائيا؟')) return;
  await api('/api/admin/bot-action', { botId, action });
  toast('تم تنفيذ الأمر');
  await loadAdmin();
}

function openSettings(botId) {
  const bot = (state.overview?.bots || []).find((item) => item.id === botId);
  $('settingsBotId').value = botId;
  $('settingsJson').value = JSON.stringify(bot?.settings || {}, null, 2);
  $('settingsMsg').textContent = '';
  $('settingsDialog').showModal();
}

async function saveSettings() {
  try {
    JSON.parse($('settingsJson').value || '{}');
    await api('/api/admin/settings', { botId: $('settingsBotId').value, settings: $('settingsJson').value });
    $('settingsDialog').close();
    toast('تم حفظ الإعدادات');
    await loadAdmin();
  } catch (error) {
    $('settingsMsg').textContent = error.message;
  }
}

function renderMember() {
  const data = state.member || {};
  const session = state.session || {};
  $('memberName').textContent = `مرحبا ${session.globalName || session.username || session.userId}`;
  $('memberPlan').textContent = `رتبتك الحالية: ${data.userPlan?.name || 'free'} / حد البوتات: ${data.userPlan?.limit ?? '-'}`;
  const bots = data.bots || [];
  $('memberBots').innerHTML = bots.length ? bots.map((bot) => `
    <article class="botCard">
      <h3>${escapeHtml(bot.name)}</h3>
      <p>${escapeHtml(bot.type)} / <span class="status-${escapeHtml(bot.status)}">${escapeHtml(bot.status)}</span></p>
      <div class="botMeta"><span>${escapeHtml(bot.clientId || '-')}</span><span>${bot.heartbeat ? `${bot.heartbeat.ping}ms` : 'no heartbeat'}</span><span>${escapeHtml(bot.plan || '-')}</span></div>
      <div class="actions">
        <button class="btn glass mini" onclick="memberBotAction('${bot.id}','restart')">Restart</button>
        <button class="btn ghost mini" onclick="memberBotAction('${bot.id}','stop')">Stop</button>
        <button class="btn danger mini" onclick="memberBotAction('${bot.id}','delete')">Delete</button>
      </div>
    </article>
  `).join('') : '<div class="dashCard"><h3>لا يوجد بوتات بعد</h3><p class="muted">اضغط إنشاء بوت جديد وابدأ أول مشروع.</p></div>';
}

function openCreateBot() {
  $('createBotMsg').textContent = '';
  $('createBotDialog').showModal();
}

async function createBot() {
  $('createBotMsg').textContent = 'جاري إنشاء البوت...';
  try {
    await api('/api/member/create-bot', {
      type: $('botType').value,
      name: $('botName').value,
      clientId: $('botClientId').value,
      token: $('botToken').value
    });
    $('createBotDialog').close();
    toast('تم إنشاء البوت وتشغيله');
    await loadMember();
  } catch (error) {
    $('createBotMsg').textContent = error.message;
  }
}

async function memberBotAction(botId, action) {
  if (action === 'delete' && !confirm('حذف هذا البوت؟')) return;
  await api('/api/member/bot-action', { botId, action });
  toast('تم تنفيذ الأمر');
  await loadMember();
}

function updateStats(stats = {}) {
  $('statTotal').textContent = stats.total || 0;
  $('statRunning').textContent = stats.running || 0;
  $('statGuilds').textContent = stats.guilds || 0;
}

async function api(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({ ok: false, error: 'Bad response' }));
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Request failed');
  return data;
}

function scrollToId(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function writeConsole(lines) {
  $('liveConsole').textContent = lines.map((line) => `> ${line}`).join('\n');
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.add('hidden'), 3600);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#096;');
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function tabLabel(tab) {
  return { bots: 'البوتات', logs: 'Logs', users: 'المستخدمين', settings: 'الإعدادات' }[tab];
}
