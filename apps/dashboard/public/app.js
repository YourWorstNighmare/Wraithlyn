const state = { user: null, csrfToken: '', guilds: [], guild: null, settings: null, channels: [], view: 'overview', section: 'general', dirty: false };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const authView = $('#auth-view');
const loadingView = $('#loading-view');
const dashboardView = $('#dashboard-view');
let toastTimer;

function showToast(message, type = 'success') {
  const toast = $('#toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3200);
}

async function api(path, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  if (options.method && options.method !== 'GET') headers['X-CSRF-Token'] = state.csrfToken;
  const response = await fetch(path, { ...options, headers, credentials: 'same-origin' });
  const payload = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function displayAuth() {
  document.body.classList.add('public-entry');
  document.body.classList.remove('setup-entry');
  loadingView.hidden = true;
  dashboardView.hidden = true;
  $('#setup-view').hidden = true;
  authView.hidden = false;
  const error = new URLSearchParams(location.search).get('auth');
  if (error === 'expired') $('#auth-message').textContent = 'Your sign-in request expired. Please try again.';
  if (error === 'failed') $('#auth-message').textContent = 'Discord sign-in did not complete. Please try again.';
}

function displaySetup(missing = []) {
  document.body.classList.add('setup-entry');
  document.body.classList.remove('public-entry');
  loadingView.hidden = true;
  authView.hidden = true;
  dashboardView.hidden = true;
  $('#setup-view').hidden = false;
  const list = $('#setup-missing');
  list.replaceChildren();
  for (const name of missing) {
    const item = document.createElement('div');
    item.className = 'setup-item';
    const marker = document.createElement('span');
    marker.textContent = '•';
    const label = document.createElement('code');
    label.textContent = name;
    item.append(marker, label);
    list.append(item);
  }
  if (!missing.length) {
    const item = document.createElement('div');
    item.className = 'setup-item';
    item.textContent = 'Configuration looks complete. If this screen remains, restart the dashboard service.';
    list.append(item);
  }
}

function displayDashboard() {
  document.body.classList.remove('public-entry', 'setup-entry');
  loadingView.hidden = true;
  authView.hidden = true;
  dashboardView.hidden = false;
  $('#user-card').hidden = false;
  $('#user-name').textContent = state.user.globalName || state.user.username;
  if (state.user.avatar) {
    $('#user-avatar').src = `https://cdn.discordapp.com/avatars/${encodeURIComponent(state.user.id)}/${encodeURIComponent(state.user.avatar)}.png?size=64`;
  } else {
    $('#user-avatar').src = `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(state.user.id) >> 22n) % 6}.png`;
  }
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'W';
}

function renderGuilds() {
  const grid = $('#guild-grid');
  grid.replaceChildren();
  $('#server-count').textContent = String(state.guilds.length).padStart(2, '0');
  $('#server-count-label').textContent = `${state.guilds.length} SERVER${state.guilds.length === 1 ? '' : 'S'}`;
  $('#empty-guilds').hidden = state.guilds.length > 0;
  for (const guild of state.guilds) {
    const button = document.createElement('button');
    button.className = 'guild-card';
    const icon = document.createElement(guild.icon ? 'img' : 'span');
    icon.className = 'guild-icon';
    if (guild.icon) icon.src = `https://cdn.discordapp.com/icons/${encodeURIComponent(guild.id)}/${encodeURIComponent(guild.icon)}.png?size=96`;
    else icon.textContent = initials(guild.name);
    icon.alt = '';
    const details = document.createElement('span');
    details.className = 'guild-detail';
    const name = document.createElement('b');
    name.textContent = guild.name;
    const status = document.createElement('small');
    const dot = document.createElement('i');
    status.append(dot, document.createTextNode(' Wraithlyn is ready'));
    details.append(name, status);
    const arrow = document.createElement('span');
    arrow.className = 'guild-arrow';
    arrow.textContent = '›';
    button.append(icon, details, arrow);
    button.addEventListener('click', () => void openGuild(guild.id));
    grid.append(button);
  }
}

async function loadGuilds() {
  const error = $('#overview-error');
  error.hidden = true;
  $('#refresh-guilds').disabled = true;
  try {
    const result = await api('/api/guilds');
    state.guilds = result.guilds;
    renderGuilds();
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
    showToast(err.message, 'error');
  } finally {
    $('#refresh-guilds').disabled = false;
  }
}

function fillSelect(select, channels, selected, allowNone = true) {
  select.replaceChildren();
  const prompt = document.createElement('option');
  prompt.value = '';
  prompt.textContent = allowNone ? 'No channel selected' : 'Select a channel…';
  select.append(prompt);
  for (const channel of channels) {
    const option = document.createElement('option');
    option.value = channel.id;
    option.textContent = `# ${channel.name}`;
    select.append(option);
  }
  select.value = selected || '';
}

async function openGuild(guildId) {
  try {
    const result = await api(`/api/guilds/${encodeURIComponent(guildId)}`);
    state.guild = result.guild;
    state.settings = result.settings;
    state.channels = result.channels;
    $('#guild-title').textContent = result.guild.name;
    $('#prefix').value = result.settings.prefix;
    $('#logging-enabled').checked = result.settings.logging.enabled;
    fillSelect($('#audit-channel'), result.channels, result.settings.logging.auditChannelId);
    $('#welcome-enabled').checked = result.settings.welcome.enabled;
    fillSelect($('#welcome-channel'), result.channels, result.settings.welcome.channelId, false);
    fillSelect($('#alert-channel'), result.channels, '', false);
    $('#welcome-message').value = result.settings.welcome.message;
    $('#welcome-ping').checked = result.settings.welcome.ping;
    updateWelcomePreview();
    renderAlerts();
    markClean();
    showView('settings');
    showSection('general');
  } catch (error) {
    showToast(error.message, 'error');
    if (error.message.includes('Sign in')) displayAuth();
  }
}

function renderAlerts() {
  const alerts = state.settings.socialAlerts || [];
  const list = $('#alerts-list');
  list.replaceChildren();
  $('#alerts-empty').hidden = alerts.length > 0;
  $('#alerts-used').textContent = String(alerts.length);
  $('#alert-count').textContent = String(alerts.length);
  $('#add-alert').disabled = alerts.length >= 10;
  for (const [index, alert] of alerts.entries()) {
    const card = document.createElement('div');
    card.className = 'alert-card';
    const mark = document.createElement('span');
    mark.className = 'youtube-mark';
    mark.textContent = '▶';
    const detail = document.createElement('span');
    detail.className = 'alert-detail';
    const source = document.createElement('b');
    source.textContent = alert.sourceId;
    const destination = state.channels.find((channel) => channel.id === alert.destinationId);
    const destinationText = document.createElement('small');
    destinationText.textContent = `Posts in #${destination?.name || 'unknown channel'}`;
    detail.append(source, destinationText);
    const remove = document.createElement('button');
    remove.className = 'remove-alert';
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove alert for ${alert.sourceId}`);
    remove.addEventListener('click', () => {
      state.settings.socialAlerts.splice(index, 1);
      renderAlerts();
      markDirty();
    });
    card.append(mark, detail, remove);
    list.append(card);
  }
}

function updateWelcomePreview() {
  const message = $('#welcome-message').value || 'Welcome {user} to {server}!';
  const output = message
    .replaceAll('{user.mention}', '@NewMember')
    .replaceAll('{user.username}', 'NewMember')
    .replaceAll('{guild.memberCount}', '128')
    .replaceAll('{user}', '@NewMember')
    .replaceAll('{username}', 'NewMember')
    .replaceAll('{server.name}', state.guild?.name || 'Your Server')
    .replaceAll('{guild.name}', state.guild?.name || 'Your Server')
    .replaceAll('{server}', state.guild?.name || 'Your Server')
    .replaceAll('{memberCount}', '128');
  $('#welcome-preview').textContent = output;
  $('#message-count').textContent = `${$('#welcome-message').value.length} / 1,000`;
}

function markDirty() {
  state.dirty = true;
  $$('.saved-state').forEach((node) => {
    node.classList.add('unsaved');
    node.lastChild.textContent = ' Unsaved changes';
  });
}

function markClean() {
  state.dirty = false;
  $$('.saved-state').forEach((node) => {
    node.classList.remove('unsaved');
    node.lastChild.textContent = ' All changes saved';
  });
}

async function saveSettings() {
  if (!state.guild) return;
  const payload = {
    prefix: $('#prefix').value,
    logging: { enabled: $('#logging-enabled').checked, auditChannelId: $('#audit-channel').value || null },
    welcome: {
      enabled: $('#welcome-enabled').checked,
      channelId: $('#welcome-channel').value || null,
      message: $('#welcome-message').value,
      ping: $('#welcome-ping').checked,
    },
    socialAlerts: state.settings.socialAlerts.map(({ sourceId, destinationId }) => ({ sourceId, destinationId })),
  };
  const buttons = [$('#save-settings'), $('#save-settings-bottom')];
  buttons.forEach((button) => { button.disabled = true; button.textContent = 'Saving…'; });
  try {
    const result = await api(`/api/guilds/${encodeURIComponent(state.guild.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    state.settings = result.settings;
    markClean();
    renderAlerts();
    showToast('Your server settings are saved.', 'success');
  } catch (error) {
    $('#settings-error').textContent = error.message;
    $('#settings-error').hidden = false;
    showToast(error.message, 'error');
  } finally {
    buttons[0].innerHTML = '<span>⌘</span> Save changes';
    buttons[1].innerHTML = 'Save changes <span>→</span>';
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function showView(view) {
  state.view = view;
  $('#overview-page').hidden = view !== 'overview';
  $('#settings-page').hidden = view !== 'settings';
  $('#breadcrumb-current').textContent = view === 'overview' ? 'Overview' : state.guild?.name || 'Settings';
  $$('.nav-link').forEach((button) => button.classList.toggle('active', view === 'overview' ? button.dataset.view === 'overview' : button.dataset.view === state.section));
  $('#sidebar').classList.remove('open');
  $('#settings-error').hidden = true;
}

function showSection(section) {
  state.section = section;
  $$('.settings-section').forEach((node) => { node.hidden = node.id !== `section-${section}`; });
  $$('.settings-tab').forEach((node) => node.classList.toggle('active', node.dataset.section === section));
  $$('.nav-link').forEach((node) => node.classList.toggle('active', node.dataset.view === section));
  $('#breadcrumb-current').textContent = `${state.guild?.name || 'Server'} / ${section[0].toUpperCase()}${section.slice(1)}`;
}

function bindEvents() {
  $('#refresh-guilds').addEventListener('click', () => void loadGuilds());
  $('#retry-setup').addEventListener('click', () => location.reload());
  $('#back-to-overview').addEventListener('click', () => showView('overview'));
  $('#save-settings').addEventListener('click', () => void saveSettings());
  $('#save-settings-bottom').addEventListener('click', () => void saveSettings());
  $('#menu-toggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#logout').addEventListener('click', async () => {
    try {
      await api('/auth/logout', { method: 'POST', body: '{}' });
      location.assign('/');
    } catch (error) { showToast(error.message, 'error'); }
  });
  $$('.nav-link').forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.view === 'overview') return showView('overview');
    if (!state.guild) {
      showView('overview');
      return showToast('Choose a server first.', 'error');
    }
    showView('settings');
    showSection(button.dataset.view);
  }));
  $$('.settings-tab').forEach((button) => button.addEventListener('click', () => showSection(button.dataset.section)));
  $('#add-alert').addEventListener('click', () => {
    const sourceId = $('#youtube-id').value.trim();
    const destinationId = $('#alert-channel').value;
    if (!/^UC[\w-]{22}$/.test(sourceId)) return showToast('Enter a valid YouTube channel ID (24 characters starting with UC).', 'error');
    if (!destinationId) return showToast('Choose a channel for the alert.', 'error');
    if (state.settings.socialAlerts.some((alert) => alert.sourceId === sourceId)) return showToast('That creator is already on this server’s alert list.', 'error');
    if (state.settings.socialAlerts.length >= 10) return showToast('This server has reached its 10 alert limit.', 'error');
    state.settings.socialAlerts.push({ sourceId, destinationId, lastItemId: null });
    $('#youtube-id').value = '';
    renderAlerts();
    markDirty();
  });
  for (const selector of ['#prefix', '#logging-enabled', '#audit-channel', '#welcome-enabled', '#welcome-channel', '#welcome-message', '#welcome-ping']) {
    $(selector).addEventListener('input', () => { markDirty(); if (selector === '#welcome-message') updateWelcomePreview(); });
    $(selector).addEventListener('change', () => { markDirty(); if (selector === '#welcome-message') updateWelcomePreview(); });
  }
  $('#welcome-message').addEventListener('input', updateWelcomePreview);
  window.addEventListener('beforeunload', (event) => {
    if (!state.dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

async function start() {
  $('#year').textContent = new Date().getFullYear();
  $('#invite-link').href = '/invite';
  bindEvents();
  try {
    const session = await api('/api/session');
    if (!session.authenticated) return displayAuth();
    state.user = session.user;
    state.csrfToken = session.csrfToken;
    displayDashboard();
    await loadGuilds();
  } catch (error) {
    if (error.payload?.setupRequired) return displaySetup(error.payload.missing);
    displayAuth();
    $('#auth-message').textContent = error.status === 503
      ? 'The dashboard is waiting for its database connection. Check server settings and retry.'
      : 'The dashboard could not connect to its service. Check the host and retry.';
  }
}

void start();
