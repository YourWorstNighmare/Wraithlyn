import 'dotenv/config';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createCipheriv, createDecipheriv, createHmac, timingSafeEqual } from 'node:crypto';
import pg from 'pg';
import { resolvePostgresPoolConfig } from '../../src/config/database/postgres.js';

const { Pool } = pg;
const PORT = Number(process.env.DASHBOARD_PORT || process.env.PORT || process.env.SERVER_PORT || 3000);
const HOST = process.env.DASHBOARD_HOST || '0.0.0.0';
const BASE_URL = (process.env.DASHBOARD_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const CLIENT_ID = process.env.DISCORD_CLIENT_ID?.trim();
const CLIENT_SECRET = process.env.DASHBOARD_DISCORD_CLIENT_SECRET?.trim();
const BOT_TOKEN = process.env.DISCORD_TOKEN?.trim();
const SESSION_SECRET = process.env.DASHBOARD_SESSION_SECRET || '';
const CALLBACK_URL = `${BASE_URL}/auth/callback`;
const DISCORD_API = 'https://discord.com/api/v10';
const MAX_BODY_BYTES = 16_000;
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const COOKIE_NAME = BASE_URL.startsWith('https://') ? '__Host-wraithlyn_session' : 'wraithlyn_session';
const staticRoot = resolve(fileURLToPath(new URL('./public/', import.meta.url)));
const loginStates = new Map();
const rateLimits = new Map();

let pool;
let botUserId;

function requiredEnv() {
    const missing = [
        ['DISCORD_CLIENT_ID', CLIENT_ID],
        ['DASHBOARD_DISCORD_CLIENT_SECRET', CLIENT_SECRET],
        ['DISCORD_TOKEN', BOT_TOKEN],
        ['DASHBOARD_SESSION_SECRET (32+ characters)', SESSION_SECRET.length >= 32 ? SESSION_SECRET : ''],
        ['POSTGRES_URL or POSTGRES_* settings', process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.POSTGRES_PASSWORD],
        ...(process.env.NODE_ENV === 'production' && !process.env.DASHBOARD_URL?.startsWith('https://')
            ? [['DASHBOARD_URL (public HTTPS URL)', '']]
            : []),
    ].filter(([, value]) => !value).map(([name]) => name);
    return missing;
}

function safeEqual(a, b) {
    const left = Buffer.from(String(a));
    const right = Buffer.from(String(b));
    return left.length === right.length && timingSafeEqual(left, right);
}

function parseCookies(request) {
    return Object.fromEntries((request.headers.cookie || '').split(';').map((part) => {
        const index = part.indexOf('=');
        if (index < 0) return ['', ''];
        const key = part.slice(0, index).trim();
        const value = part.slice(index + 1).trim();
        try { return [key, decodeURIComponent(value)]; } catch { return [key, '']; }
    }).filter(([key]) => key));
}

function setCookie(response, request, name, value, maxAge) {
    const secure = BASE_URL.startsWith('https://') || request.headers['x-forwarded-proto'] === 'https';
    const options = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
    response.setHeader('Set-Cookie', `${name}=${encodeURIComponent(value)}; ${options}`);
}

function clearCookie(response, request, name) {
    setCookie(response, request, name, '', 0);
}

function encryptSession(session) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', createHashKey(SESSION_SECRET), iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(session)), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function decryptSession(token) {
    try {
        const bytes = Buffer.from(token, 'base64url');
        if (bytes.length < 29) return null;
        const iv = bytes.subarray(0, 12);
        const tag = bytes.subarray(12, 28);
        const decipher = createDecipheriv('aes-256-gcm', createHashKey(SESSION_SECRET), iv);
        decipher.setAuthTag(tag);
        const value = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
        const session = JSON.parse(value);
        if (!session.expiresAt || session.expiresAt <= Date.now()) return null;
        return session;
    } catch {
        return null;
    }
}

function createHashKey(secret) {
    return createHmac('sha256', 'wraithlyn-dashboard-cookie-v1').update(secret).digest();
}

function encodeState(state) {
    const payload = Buffer.from(JSON.stringify({ state, expiresAt: Date.now() + 10 * 60_000 })).toString('base64url');
    const signature = createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    return `${payload}.${signature}`;
}

function decodeState(token) {
    try {
        const [payload, signature] = token.split('.');
        const expected = createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
        if (!safeEqual(signature, expected)) return null;
        const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return value.expiresAt > Date.now() ? value.state : null;
    } catch {
        return null;
    }
}

function sendJson(response, status, payload, headers = {}) {
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...headers,
    });
    response.end(JSON.stringify(payload));
}

function sendError(response, status, message) {
    sendJson(response, status, { error: message });
}

function securityHeaders(response) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https://cdn.discordapp.com data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
}

function rateLimit(request, response) {
    const ip = request.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const current = rateLimits.get(ip);
    if (!current || current.resetAt < now) {
        rateLimits.set(ip, { count: 1, resetAt: now + 60_000 });
        return false;
    }
    current.count += 1;
    if (current.count <= 120) return false;
    sendError(response, 429, 'Too many requests. Please wait a minute and try again.');
    return true;
}

function assertOrigin(request) {
    const origin = request.headers.origin;
    return Boolean(origin && origin === new URL(BASE_URL).origin);
}

function parseGuildPermissions(guild) {
    try {
        const permissions = BigInt(guild.permissions || '0');
        return Boolean(guild.owner || (permissions & 0x8n) !== 0n || (permissions & 0x20n) !== 0n);
    } catch {
        return Boolean(guild.owner);
    }
}

async function discordFetch(path, options = {}) {
    const response = await fetch(`${DISCORD_API}${path}`, {
        ...options,
        headers: { 'User-Agent': 'Wraithlyn Dashboard/1.0', ...(options.headers || {}) },
        signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
        const error = new Error(`Discord API returned ${response.status}`);
        error.status = response.status;
        throw error;
    }
    return response.status === 204 ? null : response.json();
}

async function discordTokenRequest(values) {
    const response = await fetch(`${DISCORD_API}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Wraithlyn Dashboard/1.0' },
        body: new URLSearchParams({ ...values, client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
        signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Discord OAuth returned ${response.status}`);
    return response.json();
}

function readSession(request) {
    const token = parseCookies(request)[COOKIE_NAME];
    return token ? decryptSession(token) : null;
}

function writeSession(response, request, session) {
    setCookie(response, request, COOKIE_NAME, encryptSession(session), Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)));
}

async function ensureFreshSession(session, response, request) {
    if (session.accessTokenExpiresAt > Date.now() + 60_000) return session;
    if (!session.refreshToken) return null;
    try {
        const token = await discordTokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken });
        session.accessToken = token.access_token;
        session.refreshToken = token.refresh_token || session.refreshToken;
        session.accessTokenExpiresAt = Date.now() + token.expires_in * 1000;
        session.expiresAt = Date.now() + SESSION_SECONDS * 1000;
        writeSession(response, request, session);
        return session;
    } catch {
        return null;
    }
}

async function getUserGuilds(session) {
    return discordFetch('/users/@me/guilds?limit=200', {
        headers: { Authorization: `Bearer ${session.accessToken}` },
    });
}

async function getBotGuildIds() {
    const result = await pool.query('SELECT id FROM guilds');
    return new Set(result.rows.map((row) => String(row.id)));
}

async function getManageableGuild(session, guildId) {
    if (!/^\d{17,20}$/.test(guildId || '')) return null;
    const [guilds, botGuildIds] = await Promise.all([getUserGuilds(session), getBotGuildIds()]);
    const userGuild = guilds.find((guild) => guild.id === guildId && parseGuildPermissions(guild));
    return userGuild && botGuildIds.has(guildId) ? userGuild : null;
}

async function getGuildSettings(guildId) {
    const [guildResult, welcomeResult] = await Promise.all([
        pool.query('SELECT config FROM guilds WHERE id = $1', [guildId]),
        pool.query('SELECT config FROM welcome_configs WHERE guild_id = $1', [guildId]),
    ]);
    if (guildResult.rowCount === 0) return null;
    const config = guildResult.rows[0].config || {};
    const welcome = welcomeResult.rows[0]?.config || {};
    return {
        prefix: typeof config.prefix === 'string' ? config.prefix : '!',
        logging: {
            enabled: Boolean(config.logging?.enabled),
            auditChannelId: config.logging?.channels?.audit || config.logChannelId || null,
        },
        welcome: {
            enabled: Boolean(welcome.enabled),
            channelId: welcome.channelId || null,
            message: welcome.welcomeMessage || 'Welcome {user} to {server}!',
            ping: Boolean(welcome.welcomePing),
        },
        socialAlerts: Array.isArray(config.socialAlerts) ? config.socialAlerts : [],
    };
}

async function getWritableTextChannels(guildId) {
    const [channels, roles, botUser] = await Promise.all([
        discordFetch(`/guilds/${guildId}/channels`, { headers: { Authorization: `Bot ${BOT_TOKEN}` } }),
        discordFetch(`/guilds/${guildId}/roles`, { headers: { Authorization: `Bot ${BOT_TOKEN}` } }),
        botUserId
            ? Promise.resolve({ id: botUserId })
            : discordFetch('/users/@me', { headers: { Authorization: `Bot ${BOT_TOKEN}` } }),
    ]);
    botUserId = botUser.id;
    const member = await discordFetch(`/guilds/${guildId}/members/${botUser.id}`, { headers: { Authorization: `Bot ${BOT_TOKEN}` } });
    const rolePermissions = new Map(roles.map((role) => [role.id, BigInt(role.permissions || '0')]));
    let base = rolePermissions.get(guildId) || 0n;
    for (const roleId of member.roles || []) base |= rolePermissions.get(roleId) || 0n;
    const isAdministrator = (base & 0x8n) !== 0n;

    const canSend = (channel) => {
        if (isAdministrator) return true;
        let permissions = base;
        const overwrites = channel.permission_overwrites || [];
        const apply = (overwrite) => {
            const deny = BigInt(overwrite.deny || '0');
            const allow = BigInt(overwrite.allow || '0');
            permissions = (permissions & ~deny) | allow;
        };
        const everyone = overwrites.find((item) => item.type === 0 && item.id === guildId);
        if (everyone) apply(everyone);
        const roleIds = new Set(member.roles || []);
        let roleDeny = 0n;
        let roleAllow = 0n;
        for (const overwrite of overwrites) {
            if (overwrite.type === 0 && roleIds.has(overwrite.id)) {
                roleDeny |= BigInt(overwrite.deny || '0');
                roleAllow |= BigInt(overwrite.allow || '0');
            }
        }
        permissions = (permissions & ~roleDeny) | roleAllow;
        const memberOverwrite = overwrites.find((item) => item.type === 1 && item.id === botUser.id);
        if (memberOverwrite) apply(memberOverwrite);
        return (permissions & 1024n) !== 0n && (permissions & 2048n) !== 0n && (permissions & 16384n) !== 0n;
    };
    return channels
        .filter((channel) => [0, 5].includes(channel.type) && canSend(channel))
        .map(({ id, name, type }) => ({ id, name, type }));
}

function validateChannelChoice(channelId, channels, allowNone = true) {
    if (allowNone && (channelId === null || channelId === '')) return true;
    return channels.some((channel) => channel.id === channelId && [0, 5].includes(channel.type));
}

function parseBody(request) {
    return new Promise((resolveBody, reject) => {
        let size = 0;
        const chunks = [];
        let oversized = false;
        request.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES && !oversized) {
                oversized = true;
                reject(new Error('Request body is too large.'));
            }
            if (!oversized) chunks.push(chunk);
        });
        request.on('end', () => {
            if (oversized) return;
            try {
                resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
            } catch {
                reject(new Error('Request body must be valid JSON.'));
            }
        });
        request.on('error', reject);
    });
}

async function saveGuildSettings(guildId, body, channels) {
    const invalid = (message) => Object.assign(new Error(message), { status: 400 });
    const prefix = String(body.prefix ?? '');
    if (prefix.length < 1 || prefix.length > 10 || /\s/.test(prefix)) {
        throw invalid('Prefix must be 1–10 characters and cannot contain spaces.');
    }

    const loggingEnabled = Boolean(body.logging?.enabled);
    const auditChannelId = body.logging?.auditChannelId || null;
    if (loggingEnabled && !auditChannelId) {
        throw invalid('Choose an audit log channel before enabling audit logging.');
    }
    if (!validateChannelChoice(auditChannelId, channels)) {
        throw invalid('Choose a valid text or announcement channel for audit logs.');
    }

    const welcomeEnabled = Boolean(body.welcome?.enabled);
    const welcomeChannelId = body.welcome?.channelId || null;
    const welcomeMessage = String(body.welcome?.message ?? '').trim();
    const welcomePing = Boolean(body.welcome?.ping);
    if (welcomeEnabled && !validateChannelChoice(welcomeChannelId, channels, false)) {
        throw invalid('Select a text or announcement channel before enabling welcome messages.');
    }
    if (!welcomeMessage || welcomeMessage.length > 1000) {
        throw invalid('Welcome message must be between 1 and 1,000 characters.');
    }
    if (!Array.isArray(body.socialAlerts)) throw invalid('Social alert settings must be a list.');
    const requestedAlerts = body.socialAlerts;
    if (requestedAlerts.length > 10) throw invalid('A server can have up to 10 social alerts.');
    const seenSources = new Set();
    for (const alert of requestedAlerts) {
        if (!/^UC[\w-]{22}$/.test(alert?.sourceId || '') || seenSources.has(alert.sourceId)) {
            throw invalid('Each alert needs a unique, valid YouTube channel ID (24 characters starting with UC).');
        }
        if (!validateChannelChoice(alert.destinationId, channels, false)) {
            throw invalid('Choose a channel where Wraithlyn can post embeds for every social alert.');
        }
        seenSources.add(alert.sourceId);
    }

    const connection = await pool.connect();
    try {
        await connection.query('BEGIN');
        const current = await connection.query('SELECT config FROM guilds WHERE id = $1 FOR UPDATE', [guildId]);
        if (current.rowCount === 0) throw new Error('Wraithlyn is not installed in this server.');
        const existingAlerts = Array.isArray(current.rows[0].config?.socialAlerts) ? current.rows[0].config.socialAlerts : [];
        const socialAlerts = requestedAlerts.map((alert) => ({
            sourceId: alert.sourceId,
            destinationId: alert.destinationId,
            lastItemId: existingAlerts.find((entry) => entry.sourceId === alert.sourceId)?.lastItemId || null,
        }));
        const updatedGuild = await connection.query(
            `UPDATE guilds
             SET config = jsonb_set(
                 COALESCE(config, '{}'::jsonb) || $2::jsonb,
                 '{logging}',
                 COALESCE(config->'logging', '{}'::jsonb) || jsonb_build_object(
                     'enabled', $3::boolean,
                     'channels', COALESCE(config #> '{logging,channels}', '{}'::jsonb) || jsonb_build_object('audit', $4::text)
                 )
             ), updated_at = CURRENT_TIMESTAMP
             WHERE id = $1 RETURNING id`,
            [guildId, JSON.stringify({
                prefix,
                socialAlerts,
            }), loggingEnabled, auditChannelId],
        );
        if (updatedGuild.rowCount === 0) throw new Error('Wraithlyn is not installed in this server.');

        await connection.query(
            `INSERT INTO welcome_configs (guild_id, config, updated_at)
             VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
             ON CONFLICT (guild_id) DO UPDATE SET
               config = COALESCE(welcome_configs.config, '{}'::jsonb) || EXCLUDED.config,
               updated_at = CURRENT_TIMESTAMP`,
            [guildId, JSON.stringify({
                enabled: welcomeEnabled,
                channelId: welcomeChannelId,
                welcomeMessage,
                welcomePing,
            })],
        );
        await connection.query('COMMIT');
    } catch (error) {
        await connection.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        connection.release();
    }
}

async function handleApi(request, response, url) {
    if (url.pathname === '/api/session' && request.method === 'GET') {
        const missing = requiredEnv();
        if (missing.length) return sendJson(response, 503, { setupRequired: true, missing });
        const session = readSession(request);
        if (!session) return sendJson(response, 200, { authenticated: false });
        const fresh = await ensureFreshSession(session, response, request);
        if (!fresh) {
            clearCookie(response, request, COOKIE_NAME);
            return sendJson(response, 200, { authenticated: false });
        }
        return sendJson(response, 200, {
            authenticated: true,
            csrfToken: session.csrfToken,
            user: {
                id: session.user.id,
                username: session.user.username,
                globalName: session.user.global_name,
                avatar: session.user.avatar,
            },
        });
    }

    if (!request.url.startsWith('/api/')) return false;
    const session = readSession(request);
    if (!session) return sendError(response, 401, 'Sign in with Discord to continue.');
    const fresh = await ensureFreshSession(session, response, request);
    if (!fresh) return sendError(response, 401, 'Your Discord session expired. Sign in again.');

    if (request.method !== 'GET') {
        if (!assertOrigin(request)) return sendError(response, 403, 'Request origin could not be verified.');
        if (!safeEqual(request.headers['x-csrf-token'] || '', session.csrfToken || '')) {
            return sendError(response, 403, 'Security token expired. Refresh the page and try again.');
        }
    }

    if (url.pathname === '/api/guilds' && request.method === 'GET') {
        const [discordGuilds, botGuildIds] = await Promise.all([getUserGuilds(session), getBotGuildIds()]);
        const guilds = discordGuilds
            .filter((guild) => parseGuildPermissions(guild) && botGuildIds.has(guild.id))
            .map((guild) => ({ id: guild.id, name: guild.name, icon: guild.icon }));
        return sendJson(response, 200, { guilds });
    }

    const match = url.pathname.match(/^\/api\/guilds\/(\d{17,20})(?:\/(channels))?$/);
    if (!match) return sendError(response, 404, 'Not found.');
    const [, guildId, resource] = match;
    const guild = await getManageableGuild(session, guildId);
    if (!guild) return sendError(response, 404, 'Server not found or you do not have Manage Server permission.');

    if (request.method === 'GET' && !resource) {
        const [settings, channels] = await Promise.all([
            getGuildSettings(guildId),
            getWritableTextChannels(guildId),
        ]);
        if (!settings) return sendError(response, 404, 'Wraithlyn has not saved settings for this server yet.');
        return sendJson(response, 200, {
            guild: { id: guild.id, name: guild.name, icon: guild.icon },
            settings,
            channels,
        });
    }

    if (request.method === 'PUT' && !resource) {
        const body = await parseBody(request);
        const channels = await getWritableTextChannels(guildId);
        await saveGuildSettings(guildId, body, channels);
        const settings = await getGuildSettings(guildId);
        return sendJson(response, 200, { ok: true, settings, guild: { id: guild.id, name: guild.name, icon: guild.icon } });
    }

    return sendError(response, 405, 'Method not allowed.');
}

function contentType(path) {
    return ({ '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' })[extname(path)] || 'application/octet-stream';
}

async function serveStatic(pathname, response) {
    const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
    const file = resolve(staticRoot, relative);
    if (file !== staticRoot && !file.startsWith(`${staticRoot}${sep}`)) {
        sendError(response, 404, 'Not found.');
        return;
    }
    try {
        const data = await readFile(file);
        response.writeHead(200, { 'Content-Type': contentType(file), 'Cache-Control': file.endsWith('.html') ? 'no-cache' : 'public, max-age=3600' });
        response.end(data);
    } catch {
        sendError(response, 404, 'Not found.');
    }
}

async function requestHandler(request, response) {
    securityHeaders(response);
    if (rateLimit(request, response)) return;
    const url = new URL(request.url, BASE_URL);

    if (url.pathname === '/healthz') {
        return sendJson(response, 200, { ok: Boolean(pool), service: 'wraithlyn-dashboard' });
    }

    if (url.pathname === '/invite' && request.method === 'GET') {
        if (requiredEnv().length) return sendError(response, 503, 'Dashboard setup is incomplete.');
        const query = new URLSearchParams({ client_id: CLIENT_ID, scope: 'bot applications.commands' });
        response.writeHead(302, { Location: `https://discord.com/oauth2/authorize?${query}` });
        return response.end();
    }

    if (url.pathname === '/auth/login' && request.method === 'GET') {
        if (requiredEnv().length) {
            response.writeHead(302, { Location: '/' });
            return response.end();
        }
        const state = randomBytes(24).toString('base64url');
        loginStates.set(state, Date.now() + 10 * 60_000);
        setCookie(response, request, 'wraithlyn_oauth_state', encodeState(state), 600);
        const query = new URLSearchParams({
            client_id: CLIENT_ID,
            redirect_uri: CALLBACK_URL,
            response_type: 'code',
            scope: 'identify guilds',
            state,
        });
        response.writeHead(302, { Location: `https://discord.com/oauth2/authorize?${query}` });
        return response.end();
    }

    if (url.pathname === '/auth/callback' && request.method === 'GET') {
        const state = url.searchParams.get('state') || '';
        const stateCookie = decodeState(parseCookies(request).wraithlyn_oauth_state || '');
        const stateExpiry = loginStates.get(state);
        loginStates.delete(state);
        clearCookie(response, request, 'wraithlyn_oauth_state');
        if (!state || state !== stateCookie || !stateExpiry || stateExpiry <= Date.now()) {
            response.writeHead(302, { Location: '/?auth=expired' });
            return response.end();
        }
        try {
            const code = url.searchParams.get('code');
            if (!code) throw new Error('Discord did not return an authorization code.');
            const token = await discordTokenRequest({ grant_type: 'authorization_code', code, redirect_uri: CALLBACK_URL });
            const user = await discordFetch('/users/@me', { headers: { Authorization: `Bearer ${token.access_token}` } });
            const session = {
                user,
                accessToken: token.access_token,
                refreshToken: token.refresh_token,
                accessTokenExpiresAt: Date.now() + token.expires_in * 1000,
                expiresAt: Date.now() + SESSION_SECONDS * 1000,
                csrfToken: randomBytes(32).toString('base64url'),
            };
            writeSession(response, request, session);
            response.writeHead(302, { Location: '/' });
            return response.end();
        } catch (error) {
            console.error('[dashboard] Discord sign-in failed:', error.message);
            response.writeHead(302, { Location: '/?auth=failed' });
            return response.end();
        }
    }

    if (url.pathname === '/auth/logout' && request.method === 'POST') {
        const session = readSession(request);
        if (!assertOrigin(request) || !session || !safeEqual(request.headers['x-csrf-token'] || '', session.csrfToken || '')) {
            return sendError(response, 403, 'Sign-out request could not be verified.');
        }
        clearCookie(response, request, COOKIE_NAME);
        response.writeHead(303, { Location: '/' });
        return response.end();
    }

    if (url.pathname.startsWith('/api/')) {
        try {
            const handled = await handleApi(request, response, url);
            if (handled !== false) return handled;
        } catch (error) {
            console.error('[dashboard] API error:', error.message);
            if (error.status === 400) return sendError(response, 400, error.message);
            if (error.status === 401) return sendError(response, 401, 'Discord session expired. Sign in again.');
            return sendError(response, 500, 'The dashboard could not complete that request. Check the server logs and try again.');
        }
    }

    if (request.method === 'GET') return serveStatic(url.pathname, response);
    sendError(response, 404, 'Not found.');
}

const missing = requiredEnv();
if (missing.length) console.error(`Dashboard setup is incomplete. The setup screen will show the missing values: ${missing.join(', ')}`);
if (!missing.length) {
    pool = new Pool({ ...resolvePostgresPoolConfig(), max: Number(process.env.DASHBOARD_DB_POOL_SIZE || 3), min: 0, idleTimeoutMillis: 15_000 });
    pool.on('error', (error) => console.error('[dashboard] PostgreSQL pool error:', error.message));
}

const server = createServer((request, response) => void requestHandler(request, response).catch((error) => {
    console.error('[dashboard] Unhandled request error:', error.message);
    if (!response.headersSent) sendError(response, 500, 'Unexpected dashboard error.');
    else response.destroy();
}));

server.listen(PORT, HOST, () => console.log(`Wraithlyn dashboard listening on ${HOST}:${PORT} (${BASE_URL})`));

async function shutdown(signal) {
    console.log(`[dashboard] ${signal}; closing server and PostgreSQL pool.`);
    server?.close();
    if (pool) await pool.end();
    process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
