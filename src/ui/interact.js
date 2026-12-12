// 留点什么 / 说句话 —— 两个底部抽屉
import { $, el, toast, ICONS } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';

let content = null;

export function initInteract(c) {
  content = c;

  $('#btnGift').addEventListener('click', () => openSheet('sheetGift'));
  $('#btnSay').addEventListener('click', () => openSheet('sheetSay'));
  $('#btnDecor')?.addEventListener('click', () => {
    const area = getState().scene === 'home' ? 'home' : 'yard';
    openSheet('sheetDecor');
    document.dispatchEvent(new CustomEvent('app:open-decor', { detail: { area } }));
  });

  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) closeAll();
    if (e.target.id === 'scrim') closeAll();
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('#panelTrace').hidden) $('#traceBack').click();
    else closeAll();
  });

  renderGifts();
  renderSayings();

  $('#saySend').addEventListener('click', sendCustom);
  $('#sayInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') sendCustom();
  });
}

function openSheet(id) {
  closeAll();
  $('#scrim').hidden = false;
  $('#' + id).hidden = false;
}

function closeAll() {
  $('#scrim').hidden = true;
  $('#sheetGift').hidden = true;
  $('#sheetSay').hidden = true;
  $('#sheetPack').hidden = true;
  $('#sheetDecor').hidden = true;
  $('#sheetVisitor').hidden = true;
  $('#panelMail').hidden = true;
  $('#panelShop').hidden = true;
  $('#panelTrace').hidden = true;
  $('#panelMemory').hidden = true;
}

function renderGifts() {
  const list = $('#giftList');
  list.innerHTML = '';
  const s = getState();

  for (const g of content.gifts) {
    const given = s.giftsLeft.includes(g.id);
    list.append(el('button', {
      class: 'gift',
      type: 'button',
      disabled: given ? '' : null,
      style: given ? 'opacity:.45' : '',
      onclick: () => {
        if (getState().giftsLeft.includes(g.id)) return;
        dispatch({ type: 'LEAVE_GIFT', id: g.id });
        closeAll();
        renderGifts();
        toast(content.giftReplies[g.id] || '它看了一眼。');
      }
    },
      el('span', { html: ICONS[g.icon] || ICONS.parcel }),
      el('b', {}, g.name),
      el('i', {}, given ? '已经留过了' : g.desc)
    ));
  }
}

function renderSayings() {
  const list = $('#sayList');
  list.innerHTML = '';
  for (const text of content.sayings) {
    list.append(el('button', {
      class: 'say-chip',
      type: 'button',
      onclick: () => {
        dispatch({ type: 'SAY', text });
        closeAll();
        const reply = content.sayReplies[Math.floor(Math.random() * content.sayReplies.length)];
        toast(reply);
      }
    }, text));
  }
}

function sendCustom() {
  const input = $('#sayInput');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  dispatch({ type: 'SAY', text });
  input.value = '';
  closeAll();
  toast('它耳朵动了一下。好像听见了。');
}
