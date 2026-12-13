// PocketBase 玩家接口；不在存档或导出文件中保存账号信息。
import { getState, importSave, saveNow, recoveredLocal } from './store.js';

const base = (window.__GAME_SAVE_API__ || 'https://save-api.tyan-hnu.cn').replace(/\/$/, '');
const key = `kuri-days:cloud:${base}`;
const records = '/api/collections/saves/records';
const gameId = 'kuri-days';
const slot = 'main';
let account;
try { account = JSON.parse(localStorage.getItem(key)); } catch { /* 仍可离线游玩 */ }
export const session = () => account;
const changed = () => window.dispatchEvent(new Event('app:cloud-account'));

function remember(next) {
  if (next) localStorage.setItem(key, JSON.stringify(next));
  else localStorage.removeItem(key);
  account = next;
}
export function logout() {
  remember(null);
  changed();
}
window.addEventListener('storage', e => {
  if (e.key !== key && e.key !== null) return;
  account = JSON.parse(localStorage.getItem(key));
  changed();
});
function unlink() {
  if (account?.link) remember({ ...account, link: null });
}
// 回退到备份或从文件导入后，不能把旧进度当作云端的后续版本。
if (recoveredLocal) unlink();
window.addEventListener('app:imported', unlink);
window.addEventListener('app:local-saved', () => {
  if (account?.link && !account.dirty) {
    try { remember({ ...account, dirty: true }); } catch { account.dirty = true; }
  }
});

async function request(path, method = 'GET', body, auth = true) {
  const user = account;
  if (auth && !user) throw new Error('请先登录云存档。');
  const headers = {};
  if (auth) headers.Authorization = user.token;
  if (body) headers['Content-Type'] = 'application/json';
  let response, result;
  try {
    response = await fetch(base + path, { method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    result = await response.json();
  } catch { throw new Error('暂时连不上服务器，请稍后重试。本机进度不受影响。'); }
  if (user?.token !== account?.token) throw new Error('登录状态已变化，请重试。');
  if (!response.ok) {
    if (response.status === 401 && auth) logout();
    const message = ({401:'登录已过期，请重新登录。',409:'记录已更新，请刷新。',429:'操作太频繁，请稍后再试。'})[response.status];
    throw Object.assign(new Error(message || `服务器未接受请求（${response.status}）。`), { status: response.status });
  }
  return result;
}

export async function login(email, password, register) {
  try {
    if (register) await request('/api/collections/users/records', 'POST', {
      email, password, passwordConfirm: password, name: email.split('@')[0]
    }, false);
    const { record, token } = await request('/api/collections/users/auth-with-password', 'POST', { identity: email, password }, false);
    if (!record?.id || !token) throw new Error('登录响应不完整，请重试。');
    remember({ id: record.id, email, token, link: null });
    changed();
  } catch (e) {
    if (e.status === 400) throw new Error(register ? '注册失败，请检查邮箱、密码或尝试直接登录。' : '邮箱或密码不正确。');
    throw e;
  }
}

export async function lookup() {
  const filter = `user="${account.id}" && gameId="${gameId}" && slot="${slot}"`;
  const { items } = await request(`${records}?perPage=1&filter=${encodeURIComponent(filter)}`);
  return items[0] || null;
}
function bind(record, dirty) {
  remember({ ...account, link: { id: record.id, lockRev: record.lockRev }, dirty });
}
export function restore(record) {
  importSave(JSON.stringify({ game: gameId, format: 1, state: record.data }));
  bind(record, false);
  location.reload();
}
export async function upload(previous) {
  if (!saveNow()) throw new Error('本机存档不可写，已暂停上传。');
  const data = getState();
  const body = { user: account.id, gameId, slot, data, schemaVersion: data.schemaVersion, lockRev: 1 };
  if (previous) Object.assign(body, { expectRev: previous.lockRev, lockRev: previous.lockRev + 1 });
  try {
    const saved = await request(records + (previous ? '/' + previous.id : ''), previous ? 'PATCH' : 'POST', body);
    bind(saved, data !== getState());
    return saved.lockRev;
  } catch (e) {
    if (account && [400, 403, 404, 409].includes(e.status)) {
      remember({ ...account, link: null });
      throw new Error('云端版本有变化或拒绝写入。已暂停同步，请核对后选择恢复或上传。');
    }
    throw e;
  }
}
export const inbox = (page, perPage = 20) => request(`/api/gm/inbox?gameId=${gameId}&page=${page}&perPage=${perPage}`);
export const mailAction = (id, action) => request(`/api/gm/inbox/${encodeURIComponent(id)}/${action}`, 'POST', {});
