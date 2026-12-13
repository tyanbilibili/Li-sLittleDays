import { $, el, toast } from '../core/util.js';
import { dispatch, getState, saveNow } from '../core/store.js';
import { session, login, logout, lookup, upload, restore, inbox, mailAction } from '../core/cloud.js';

let busy = false, unread = 0, listVersion = 0, updateCounts;
export const unreadCount = () => unread;
const status = text => { $('#cloudStatus').textContent = text; };
const systemOpen = () => !$('#panelMail').hidden && $('.is-on[data-tab="system"]');
const button = (text, onclick) => el('button', { class: 'btn btn-ghost', type: 'button', onclick }, text);
const describe = record => `云端 v${record.lockRev} · ${new Date(record.updated).toLocaleString('zh-CN')}`;

async function run(task, quiet = false) {
  if (busy) return;
  busy = true;
  const controls = document.querySelectorAll('.save-tools button, .save-tools input');
  controls.forEach(c => c.disabled = true);
  try { await task(); }
  catch (error) {
    status(error.message);
    if (!quiet) toast(error.message);
  } finally {
    busy = false;
    controls.forEach(c => c.disabled = false);
  }
}
function accountChanged() {
  const user = session();
  $('#cloudLogin').hidden = !!user;
  $('#cloudAccount').hidden = !user;
  $('#cloudIdentity').textContent = user?.email || '';
  status(!user ? '登录后可使用云存档和系统邮件。退出登录不会删除本机进度。' : user.link
    ? `已关联云端 v${user.link.lockRev}，有变化时每分钟自动上传。`
    : '尚未同步。请选择上传本机或恢复云端，先导出备份更安心。');
  unread = 0;
  updateCounts();
  listVersion++;
  if (systemOpen()) renderInbox($('#mailBody'));
  else if (user) poll();
}
async function poll() {
  const version = listVersion;
  try {
    const result = await inbox(1, 1);
    if (version === listVersion) { unread = result.unread; updateCounts(); }
  } catch { /* 离线保留上一次角标 */ }
}
async function sync(previous) {
  status('正在上传…');
  const rev = await upload(previous);
  status(`已上传至云端 v${rev}，有变化时每分钟自动上传。`);
}
export function initCloud(renderCounts) {
  updateCounts = renderCounts;
  window.addEventListener('app:cloud-account', accountChanged);
  accountChanged();
  $('#cloudLogin').onsubmit = event => {
    event.preventDefault();
    run(async () => {
      status('正在连接…');
      await login($('#cloudEmail').value.trim(), $('#cloudPassword').value, event.submitter?.value === 'register');
      $('#cloudPassword').value = '';
      const record = await lookup();
      status(record ? `${describe(record)}。请选择恢复或上传，尚未开启自动同步。` : '还没有云存档，上传本机进度后开启同步。');
    });
  };
  $('#cloudLogout').onclick = logout;
  $('#cloudUpload').onclick = () => run(async () => {
    const record = await lookup();
    if (record && !confirm(`${describe(record)}。确定用本机进度覆盖它吗？`)) return;
    await sync(record);
  });
  $('#cloudRestore').onclick = () => run(async () => {
    const record = await lookup();
    if (!record) return status('还没有云存档。');
    if (confirm(`${describe(record)}。恢复会替换本机进度，确定继续吗？`)) restore(record);
  });
  const flush = () => {
    const user = session();
    if (user?.link && user.dirty) run(() => sync(user.link), true);
  };
  setInterval(() => {
    if (!session() || document.hidden) return;
    flush();
    poll();
  }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}

export async function renderInbox(body, page = 1) {
  const version = ++listVersion;
  if (!session()) {
    body.replaceChildren(el('p', { class: 'card' }, '请到「回忆册 → 存档与备份」登录，查看系统邮件。'));
    return;
  }
  body.textContent = '正在取信…';
  try {
    const result = await inbox(page);
    if (version !== listVersion || !$('.is-on[data-tab="system"]')) return;
    unread = result.unread;
    updateCounts();
    const nav = el('div', { class: 'cloud-row' });
    if (page > 1) nav.append(button('上一页', () => renderInbox(body, page - 1)));
    nav.append(button('刷新', () => renderInbox(body, page)));
    if (result.items.length >= result.perPage) nav.append(button('下一页', () => renderInbox(body, page + 1)));
    body.replaceChildren(...result.items.map(mailCard), nav);
    if (!result.items.length) body.prepend(el('p', { class: 'card' }, '这里没有系统邮件。'));
  } catch (error) {
    if (version === listVersion && $('.is-on[data-tab="system"]')) body.replaceChildren(error.message, button('重试', () => renderInbox(body, page)));
  }
}

const kinds = new Map([['榛果','hazelnut'], ['琥珀','amber'], ['hazelnut','hazelnut'], ['amber','amber']]);
function rewards(items) {
  return items.map(({ name, qty }) => {
    const kind = kinds.get(name.trim());
    if (!kind || !Number.isSafeInteger(qty) || qty <= 0) throw new Error('附件需要管理员确认，暂未领取。');
    return { kind, amount: qty };
  });
}
function mailCard(m) {
  const title = el('summary', {}, (m.read ? '' : '● ') + m.title);
  const card = el('details', { class: 'card system-mail' }, title,
    el('small', {}, new Date(m.createdAt).toLocaleString('zh-CN')), el('p', {}, m.body));
  for (const src of m.images || []) {
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src)) card.append(el('img', { src, alt: '邮件配图' }));
  }
  function markRead() {
    if (m.read) return;
    m.read = true;
    title.textContent = m.title;
    unread = Math.max(0, unread - 1);
    updateCounts();
  }
  card.ontoggle = async () => {
    if (!card.open || m.read) return;
    try { await mailAction(m.id, 'read'); markRead(); } catch (error) { toast(error.message); }
  };
  if (!m.items?.length) return card;
  card.append(el('p', {}, m.items.map(i => `${i.name} ×${i.qty}`).join(' · ')));
  const id = `gm:${session().id}:${m.id}`;
  const pending = `kuri-days:pending:${id}`;
  const received = () => getState().mailClaimed.includes(id);
  // 领取响应丢失时，刷新后只对本机待处理且服务端确认已领的邮件补入账。
  const recover = m.claimed && localStorage.getItem(pending) === session().link?.id && !received();
  if (received() || (m.claimed && !recover)) card.append('已领取');
  else {
    const claim = button(recover ? '补收入账' : '领取附件', () => run(async () => {
      rewards(m.items);
      const user = session();
      if (!user.link) throw new Error('请先在回忆册上传或恢复存档，再领取附件。');
      if (!saveNow()) throw new Error('本机不能保存，暂不领取。');
      const current = await lookup();
      if (current?.id !== user.link.id || current.lockRev !== user.link.lockRev) throw new Error('云端进度已变化，请先恢复云端。');
      if (!recover) localStorage.setItem(pending, user.link.id);
      let result;
      try { result = recover ? m : await mailAction(m.id, 'claim'); }
      catch (error) {
        if (error.status === 409) localStorage.removeItem(pending);
        throw error;
      }
      dispatch({ type: 'CLAIM_MAIL', id, attachments: rewards(result.items) });
      markRead();
      if (saveNow()) localStorage.removeItem(pending);
      await sync(user.link);
      toast('附件已收好。');
    }));
    card.append(claim);
  }
  return card;
}
