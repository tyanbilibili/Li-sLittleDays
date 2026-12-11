// 商店：便当 / 道具 / 家具 / 护身符
import { $, $$, el, toast, ICONS, findItem } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';
import { renderPurse } from './stage.js';

let content = null;
let active = 'bento';

const TAB_LABEL = {
  bento: '便当', tool: '道具', furniture: '家具', charm: '护身符'
};

export function initShop(c) {
  content = c;

  $('#shopTabs').addEventListener('click', e => {
    const b = e.target.closest('.tab');
    if (!b) return;
    $$('#shopTabs .tab').forEach(t => t.classList.toggle('is-on', t === b));
    active = b.dataset.shop;
    renderList();
  });

  document.addEventListener('app:open-shop', e => {
    active = e.detail?.tab || 'bento';
    $$('#shopTabs .tab').forEach(t => t.classList.toggle('is-on', t.dataset.shop === active));
    renderList();
  });
}

function renderList() {
  const body = $('#shopBody');
  body.innerHTML = '';
  const s = getState();
  const list = content.items[active] || [];

  body.append(el('p', {
    class: 'card-text',
    style: 'margin:2px 2px 12px;color:var(--ink-faint);font-size:12px'
  }, active === 'bento'
    ? '便当是消耗品，吃一次就没啦。它出门时带上，才不会去太久。'
    : active === 'tool'
      ? '道具是永久品，买一次就够了。它还会出现在明信片里。'
      : active === 'furniture'
        ? '家具会改变它的生活。放了画架，它就会去写生。'
        : '护身符用琥珀买。琥珀很难得，慢慢攒。'));

  for (const item of list) {
    const cur = item.cur || 'hazelnut';
    const price = item.price;
    const owned = (s.inventory[active] || []).includes(item.id);
    const canAfford = s.currencies[cur] >= price;
    const isPermanent = active !== 'bento' && !(item.once);

    body.append(el('div', { class: 'card' },
      el('div', { style: 'display:flex;align-items:center;gap:12px' },
        el('div', { class: 'item-ic', html: ICONS[item.icon] || ICONS.bag }),
        el('div', { class: 'item-b' },
          el('div', { class: 'item-name' }, item.name),
          el('div', { class: 'item-desc' }, item.desc)
        ),
        el('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:7px' },
          el('div', { class: 'item-price' + (cur === 'amber' ? ' is-amber' : '') },
            el('span', { html: cur === 'amber' ? ICONS.amber : ICONS.hazelnut }),
            String(price),
            el('em', { class: 'cur-tag' }, cur === 'amber' ? '琥珀' : '榛果')
          ),
          owned && isPermanent
            ? el('div', { class: 'item-badge' }, '已有')
            : el('button', {
                class: 'claim',
                type: 'button',
                disabled: canAfford ? null : '',
                style: canAfford ? '' : 'opacity:.45',
                onclick: () => buy(item, active, cur, price, owned, isPermanent)
              }, '买下')
        )
      )
    ));
  }
}

function buy(item, bucket, cur, price, owned, isPermanent) {
  const s = getState();
  if (owned && isPermanent) { toast('已经有啦。'); return; }
  if (s.currencies[cur] < price) {
    toast(cur === 'amber' ? '琥珀不够。慢慢攒，不急。' : '榛果不够。去院子里捡一些吧。');
    return;
  }
  dispatch({ type: 'BUY', itemId: item.id, bucket, cur, price });
  renderPurse();
  renderList();
  toast(`买下了「${item.name}」。`);
}
