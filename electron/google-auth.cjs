const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createHash, randomBytes } = require('node:crypto');
const { app, safeStorage, dialog, shell } = require('electron');

const scopes = {
  drive: 'https://www.googleapis.com/auth/drive.file',
  notebook: 'https://www.googleapis.com/auth/notebook',
  colab: 'https://www.googleapis.com/auth/colaboratory',
};
const file = service => path.join(app.getPath('userData'), 'google-' + service + '.bin');
const cache = new Map();

function load(service) {
  if (!Object.hasOwn(scopes, service)) throw new Error('未知 Google 服务');
  if (!fs.existsSync(file(service))) return null;
  return JSON.parse(safeStorage.decryptString(fs.readFileSync(file(service))));
}

async function token(params) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', body: new URLSearchParams(params), signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error('Google 授权失效，请重新连接：' + (data.error || response.status));
  return data;
}

async function credentials(service) {
  const client = load(service);
  if (!client) throw new Error('请在「权益中心」连接 ' + service + ' 的 Google OAuth，Antigravity 登录不包含该权限');
  const old = cache.get(service);
  if (old && old.until > Date.now()) return old;
  const { project, ...params } = client;
  const grant = await token({ ...params, grant_type: 'refresh_token' });
  const current = { project, bearer: 'Bearer ' + grant.access_token, until: Date.now() + (grant.expires_in - 120) * 1000 };
  if (load(service)?.refresh_token !== client.refresh_token) throw new Error('账号连接已更改');
  cache.set(service, current);
  return current;
}

async function authorize(parent, service) {
  if (!Object.hasOwn(scopes, service)) throw new Error('未知服务');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('当前系统不支持加密存储授权信息');
  const picked = await dialog.showOpenDialog(parent, {
    title: '选择 Google Cloud 桌面应用的 OAuth 客户端 JSON', properties: ['openFile'],
    filters: [{ name: 'Desktop OAuth Client', extensions: ['json'] }],
  });
  if (picked.canceled) return;
  let client;
  try { client = JSON.parse(fs.readFileSync(picked.filePaths[0], 'utf8')).installed; }
  catch { throw new Error('无法读取桌面 OAuth 客户端文件'); }
  if (!client?.client_id?.endsWith('.apps.googleusercontent.com') || !client.client_secret || !client.project_id) {
    throw new Error('需要桌面应用 OAuth 客户端 JSON，而非服务账号或 API Key');
  }
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const server = http.createServer();
  let timer;
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    const redirect = 'http://127.0.0.1:' + server.address().port + '/callback';
    const query = new URLSearchParams({
      response_type: 'code', client_id: client.client_id, redirect_uri: redirect, scope: scopes[service],
      access_type: 'offline', prompt: 'consent select_account', state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    });
    const code = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Google 登录超时')), 180000);
      server.on('request', (request, response) => {
        const url = new URL('http://127.0.0.1' + request.url);
        if (url.pathname !== '/callback' || url.searchParams.get('state') !== state) {
          response.writeHead(400).end();
          return;
        }
        response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        response.end('请返回 GoogleHub 查看授权结果。');
        const value = url.searchParams.get('code');
        if (value) resolve(value);
        else reject(new Error('未授予 Google 访问权限'));
      });
      shell.openExternal('https://accounts.google.com/o/oauth2/v2/auth?' + query).catch(reject);
    });
    const params = { client_id: client.client_id, client_secret: client.client_secret };
    const grant = await token({ ...params, code, code_verifier: verifier, redirect_uri: redirect, grant_type: 'authorization_code' });
    if (!grant.refresh_token || !grant.scope?.split(' ').includes(scopes[service])) throw new Error('缺少所需的离线访问权限');
    const record = { ...params, project: client.project_id, refresh_token: grant.refresh_token };
    fs.writeFileSync(file(service), safeStorage.encryptString(JSON.stringify(record)), { mode: 0o600 });
    cache.delete(service);
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

function disconnect(service) {
  if (!Object.hasOwn(scopes, service)) throw new Error('未知服务');
  cache.delete(service);
  fs.rmSync(file(service), { force: true });
}

function connections() {
  return Object.keys(scopes).filter(service => {
    try { return Boolean(load(service)?.refresh_token); } catch { return false; }
  });
}

module.exports = { credentials, authorize, disconnect, connections };
