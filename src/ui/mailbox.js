// 信箱面板：它寄来的（痕迹） / 邮包（附件邮件）
import { $, el, toast, ICONS } from '../core/util.js';
import { chapterChoices } from '../game/stories.js';
import { getState, dispatch } from '../core/store.js';

import { renderInbox, unreadCount } from './cloud.js';

let content = null;
const storyIndex = new Map();
const dateLabel = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
let currentTab = 'traces';

const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function initMailbox(c) {
  content = c;
  storyIndex.clear();
  for (const arc of c.storyArcs) for (const chapter of arc.chapters) {
    storyIndex.set(`story:${arc.id}:${chapter.id}`, { arc, day: storyIndex.size + 1 });
  }
  document.addEventListener('app:open-mail', () => { renderCounts(); renderList(); });

  $('#mailTabs').addEventListener('click', e => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    $$('#mailTabs .tab').forEach(t => t.classList.toggle('is-on', t === btn));
    renderList(btn.dataset.tab);
  });

  $('#traceBack').addEventListener('click', () => {
    $('#panelTrace').hidden = true;
    renderList(currentTab);
  });

  renderCounts();
  renderList('traces');
}

export function renderCounts() {
  const s = getState();
  const all = allTraces();
  const read = new Set(s.tracesRead);
  const unread = all.filter(t => !read.has(t.id)).length;
  const parcels = content.mail.filter(m => !s.mailClaimed.includes(m.id)).length;
  $('#traceCount').textContent = unread || all.length;
  $('#parcelCount').textContent = parcels;
  const badge = $('#mailBadge');
  $('#systemCount').textContent = unreadCount() || '';
  const total = unread + parcels + unreadCount();
  badge.textContent = total > 0 ? String(total) : '';
  badge.dataset.zero = total > 0 ? '0' : '1';
}

// 内置痕迹 + 出行带回的痕迹
function allTraces() {
  const s = getState();
  return [...s.traces, ...(s.outing.legacyMail ? content.traces : [])];
}

export function renderList(tab = currentTab) {
  currentTab = tab || 'traces';
  const body = $('#mailBody');
  body.innerHTML = '';
  const s = getState();

  if (tab === 'system') return renderInbox(body);
  if (tab === 'traces') {
    const all = allTraces();
    if (!all.length) {
      body.append(emptyState('信箱还是空的。'));
      return;
    }
    const read = new Set(s.tracesRead);
    const recent = all.filter(t => !read.has(t.id));
    const archive = all.filter(t => read.has(t.id));
    for (const t of recent) body.append(traceCard(t, false));
    // 未读永远可见，旧信分批绘制，避免打开信箱就生成一整年的卡片。
    let offset = 0;
    const more = el('button', { class: 'btn btn-ghost', type: 'button', onclick: appendBatch });
    function appendBatch() {
      more.remove();
      for (const t of archive.slice(offset, offset + 20)) body.append(traceCard(t, true));
      offset += 20;
      if (offset < archive.length) {
        more.textContent = `再翻一些旧信 · 还有 ${archive.length - offset} 封`;
        body.append(more);
      }
    }
    appendBatch();
  } else {
    if (!content.mail.length) {
      body.append(emptyState('没有邮包。'));
      return;
    }
    for (const m of content.mail) {
      body.append(parcelCard(m, s));
    }
  }
}

function traceDate(t) {
  return Number.isFinite(t.sentAt)
    ? dateLabel.format(t.sentAt)
    : t.date || '';
}

function emptyState(text) {
  return el('p', { class: 'card-text', style: 'text-align:center;padding:40px 0;color:var(--ink-faint)' }, text);
}

function traceCard(t, read) {
  const entry = storyIndex.get(t.id);
  const kicker = kindOf(t);
  return el('button', {
    class: `card${read ? '' : ' is-unread'}`,
    type: 'button',
    onclick: () => openTrace(t)
  },
    el('div', { class: 'card-kicker' }, el('span', { class: 'dot' }), kicker),
    el('h3', { class: 'card-title' }, t.type === 'postcard' && !read ? '小栗寄来的明信片' : t.title),
    el('p', { class: 'card-text' }, t.type === 'postcard' ? '点开看它写了什么……' : t.type === 'story' ? `第 ${entry?.day ?? t.chapter} 封 · ${entry?.arc.title ?? "手写信"}` : t.text),
    el('div', { class: 'card-meta' }, el('span', {}, t.from), el('span', {}, traceDate(t)))
  );
}

function parcelCard(m, s) {
  const claimed = s.mailClaimed.includes(m.id);
  const attach = el('div', { class: 'attach-list' },
    m.attachments.map(a => {
      const icon = a.kind === 'amber' ? ICONS.amber
        : a.kind === 'hazelnut' ? ICONS.hazelnut
        : ICONS.parcel.replace('<svg', '<svg style="width:12px;height:12px;fill:none;stroke:#8E5F38"');
      return el('span', { class: 'attach' }, el('span', { html: icon }), a.label);
    })
  );

  const btn = el('button', {
    class: 'claim',
    type: 'button',
    disabled: claimed ? '' : null,
    onclick: e => {
      e.stopPropagation();
      if (claimed) return;
      dispatch({ type: 'CLAIM_MAIL', id: m.id, attachments: m.attachments });
      const gained = m.attachments
        .filter(a => a.kind === 'amber' || a.kind === 'hazelnut')
        .map(a => `${a.kind === 'amber' ? '琥珀' : '榛果'} +${a.amount}`);
      toast(gained.length ? `收下了。${gained.join('，')}。` : '收下了。');
      renderCounts();
      renderList('mail');
    }
  }, claimed ? '已收下' : '收下');

  return el('div', { class: 'card' },
    el('div', { class: 'parcel' },
      el('div', { class: 'parcel-ic', html: ICONS.parcel }),
      el('div', { class: 'parcel-body' },
        el('div', { class: 'card-kicker' }, el('span', { class: 'dot' }), '邮包'),
        el('h3', { class: 'card-title' }, m.title),
        el('p', { class: 'card-text' }, m.body),
        attach,
        el('div', { class: 'card-meta', style: 'margin-bottom:11px' },
          el('span', {}, m.sender === 'kuri' ? '小栗' : '管理处'),
          el('span', {}, m.date)),
        btn
      )
    )
  );
}

function kindOf(t) { return t.type === 'postcard' ? '明信片' : t.type === 'story' ? '手写信' : '便签'; }

function openTrace(t) {
  const body = $('#traceBody');
  $('#traceTitle').textContent = kindOf(t);
  body.innerHTML = '';

  const entry = storyIndex.get(t.id);
  const text = el('p', { class: 'postcard-text' }, t.text);
  const sign = el('p', { class: 'postcard-sign' }, `—— ${t.from} · ${traceDate(t)}`);

  if (t.type === 'postcard') {
    dispatch({ type: 'SAVE_MEMORY_CARD', id: t.id });
    body.append(el('div', { class: 'postcard' },
      el('img', { src: t.art, alt: t.title, loading: 'lazy' }),
      el('div', { class: 'postcard-body' },
        el('p', { class: 'postcard-from' }, t.title),
        text, sign
      )
    ));
  } else {
    body.append(el('div', { class: 'note-paper' },
      el('h3', { class: 'postcard-from' }, t.title),
      t.type === 'story' ? el('p', { class: 'story-sequence' }, `第 ${entry?.day ?? t.chapter} 封 · ${entry?.arc.title || '手写信'} · ${t.chapter}/${entry?.arc.chapters.length ?? t.chapter}`) : null,
      text, t.echo ? el('p', { class: 'story-echo' }, t.echo) : null, sign,
      entry && t.chapter === entry.arc.chapters.length ? el('p', { class: 'story-sequence' }, `夹进回忆册的小物 · ${entry.arc.keepsake}`) : null,
      t.type === 'story' ? storyReply(t) : null
    ));
  }

  dispatch({ type: 'MARK_READ', id: t.id });
  renderCounts();
  $('#panelTrace').hidden = false;
}

function storyReply(trace) {
  const host = el('div', { class: 'story-reply' });
  const choices = chapterChoices(content.storyArcs, trace);
  function render() {
    host.replaceChildren();
    const selected = getState().traces.find(t => t.id === trace.id)?.reply;
    if (selected !== undefined && choices[selected]) {
      const choice = choices[selected];
      host.append(el('p', { class: 'story-sequence' }, `你：${choice.label}`),
        el('p', { class: 'postcard-text', role: 'status' }, choice.response));
    } else if (choices.length) {
      host.append(el('p', { class: 'story-sequence' }, '留一句回应（可选）'));
      for (const [index, choice] of choices.entries()) host.append(el('button', {
        class: 'btn btn-ghost', type: 'button', onclick: () => {
          dispatch({ type: 'STORY_REPLY', id: trace.id, choice: index });
          render();
        }
      }, choice.label));
    }
  }
  render();
  return host;
}
