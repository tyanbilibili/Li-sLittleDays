// 信箱面板：它寄来的（痕迹） / 邮包（附件邮件）
import { $, el, toast, ICONS } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';

let content = null;
let currentTab = 'traces';

const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function initMailbox(c) {
  content = c;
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
  const unread = all.filter(t => !s.tracesRead.includes(t.id)).length;
  const parcels = content.mail.filter(m => !s.mailClaimed.includes(m.id)).length;
  $('#traceCount').textContent = unread || all.length;
  $('#parcelCount').textContent = parcels;
  const badge = $('#mailBadge');
  const total = unread + parcels;
  badge.textContent = total > 0 ? String(total) : '';
  badge.dataset.zero = total > 0 ? '0' : '1';
}

// 内置痕迹 + 出行带回的痕迹
function allTraces() {
  const s = getState();
  return [...(s.traces || []), ...content.traces];
}

export function renderList(tab = currentTab) {
  currentTab = tab || 'traces';
  const body = $('#mailBody');
  body.innerHTML = '';
  const s = getState();

  if (tab === 'traces') {
    const all = allTraces();
    if (!all.length) {
      body.append(emptyState('信箱还是空的。'));
      return;
    }
    for (const t of all) {
      body.append(traceCard(t, s));
    }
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

function emptyState(text) {
  return el('p', { class: 'card-text', style: 'text-align:center;padding:40px 0;color:var(--ink-faint)' }, text);
}

function traceCard(t, s) {
  const read = s.tracesRead.includes(t.id);
  const kicker = t.type === 'postcard' ? '明信片' : '便签';
  return el('button', {
    class: `card${read ? '' : ' is-unread'}`,
    type: 'button',
    onclick: () => openTrace(t)
  },
    el('div', { class: 'card-kicker' }, el('span', { class: 'dot' }), kicker),
    el('h3', { class: 'card-title' }, t.title),
    el('p', { class: 'card-text' }, t.type === 'postcard' ? '点开看它写了什么……' : t.text),
    el('div', { class: 'card-meta' }, el('span', {}, t.from), el('span', {}, t.date))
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

function openTrace(t) {
  const body = $('#traceBody');
  $('#traceTitle').textContent = t.type === 'postcard' ? '明信片' : '便签';
  body.innerHTML = '';

  const text = el('p', { class: 'postcard-text' }, t.text);
  const sign = el('p', { class: 'postcard-sign' }, `—— ${t.from}`);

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
      el('p', { class: 'postcard-from' }, t.title),
      text, sign
    ));
  }

  dispatch({ type: 'MARK_READ', id: t.id });
  renderCounts();
  $('#panelTrace').hidden = false;
}
