// 回忆册：把已收到的明信片按目的地归档，并保存玩家备注。
import { $, el, toast } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';

let content = null;

export function initMemoryBook(c) {
  content = c;
  $('#btnMemoryExport').addEventListener('click', exportLongImage);
  renderMemoryBook();
}

async function exportLongImage() {
  const s = getState();
  const postcards = [...(s.traces || []), ...content.traces]
    .filter(t => t.type === 'postcard' && (s.memorySaved || []).includes(t.id))
    .reverse();
  const visitors = s.visitor?.history || [];
  const width = 1200;
  const cardHeight = 720;
  const height = 360 + postcards.length * cardHeight + (visitors.length ? 260 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#F6EFE2';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(176,123,79,.08)';
  for (let y = 0; y < height; y += 34) ctx.fillRect(0, y, width, 1);
  ctx.fillStyle = '#4A3F35';
  ctx.font = '48px "LXGW WenKai", serif';
  ctx.fillText('它的小日子', 82, 100);
  ctx.fillStyle = '#7A6B5B';
  ctx.font = '22px "LXGW WenKai", serif';
  ctx.fillText('这一年 · 与小栗一起收下的风景', 86, 145);

  let y = 210;
  for (const card of postcards) {
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(70, y, width - 140, cardHeight - 34);
    ctx.strokeStyle = 'rgba(74,63,53,.16)';
    ctx.strokeRect(70, y, width - 140, cardHeight - 34);
    try {
      const image = await loadImage(card.art);
      ctx.drawImage(image, 100, y + 30, width - 200, 360);
    } catch {
      ctx.fillStyle = '#E7DCC8';
      ctx.fillRect(100, y + 30, width - 200, 360);
    }
    ctx.fillStyle = '#4A3F35';
    ctx.font = '28px "LXGW WenKai", serif';
    ctx.fillText(card.title || '旅途明信片', 100, y + 440);
    ctx.fillStyle = '#7A6B5B';
    ctx.font = '22px "LXGW WenKai", serif';
    drawWrapped(ctx, card.text || '', 100, y + 485, width - 200, 34);
    const note = s.memoryNotes?.[card.id];
    if (note) {
      ctx.fillStyle = '#B07B4F';
      ctx.font = '20px "LXGW WenKai", serif';
      drawWrapped(ctx, `记：${note}`, 100, y + 615, width - 200, 30);
    }
    y += cardHeight;
  }

  if (visitors.length) {
    ctx.fillStyle = '#8E5F38';
    ctx.font = '28px "LXGW WenKai", serif';
    ctx.fillText('来过院子的小客人', 82, y + 30);
    ctx.fillStyle = '#7A6B5B';
    ctx.font = '22px "LXGW WenKai", serif';
    visitors.slice(0, 6).forEach((visitor, index) => {
      const detail = visitor.offeredItem ? `送了它「${visitor.offeredItem}」` : '在鸟屋旁坐了一会儿';
      ctx.fillText(`${visitor.name}　${detail}`, 100, y + 78 + index * 34);
    });
  }

  const link = document.createElement('a');
  link.download = '它的小日子-回忆册.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  toast('回忆册长图已经保存。');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function drawWrapped(ctx, text, x, y, maxWidth, lineHeight) {
  const lines = String(text).split('\n');
  for (const line of lines) {
    let current = '';
    for (const char of line) {
      const next = current + char;
      if (ctx.measureText(next).width > maxWidth && current) {
        ctx.fillText(current, x, y);
        y += lineHeight;
        current = char;
      } else current = next;
    }
    ctx.fillText(current, x, y);
    y += lineHeight;
  }
}

export function renderMemoryBook() {
  if (!content) return;
  const host = $('#memoryBody');
  if (!host) return;
  host.innerHTML = '';
  const s = getState();
  const postcards = [...(s.traces || []), ...content.traces]
    .filter(t => t.type === 'postcard' && (s.memorySaved || []).includes(t.id))
    .reverse();

  host.append(el('p', { class: 'memory-year' }, '这一年 · 与小栗一起收下的风景'));
  if (!postcards.length) {
    host.append(el('p', { class: 'memory-empty' }, '第一张明信片还在路上。等它寄来，再把它贴进这里。'));
  } else {
    const groups = new Map();
    for (const card of postcards) {
      const destination = card.title?.replace(/^从/, '').replace(/寄来的$/, '') || '旅途';
      if (!groups.has(destination)) groups.set(destination, []);
      groups.get(destination).push(card);
    }
    for (const [destination, cards] of groups) {
      const section = el('section', { class: 'memory-chapter' },
        el('h3', { class: 'memory-chapter-title' }, destination));
      for (const card of cards) {
        const note = el('textarea', {
          class: 'memory-note',
          maxlength: '160',
          rows: '2',
          placeholder: '写下你想记住的事……',
          'aria-label': `给${card.title}写备注`
        });
        note.value = s.memoryNotes?.[card.id] || '';
        note.addEventListener('change', () => dispatch({
          type: 'SET_MEMORY_NOTE', id: card.id, note: note.value.trim()
        }));
        section.append(el('article', { class: 'memory-card' },
          el('img', { src: card.art, alt: card.title, loading: 'lazy' }),
          el('h4', {}, card.title),
          el('p', { class: 'memory-text' }, card.text),
          note
        ));
      }
      host.append(section);
    }
  }

  const souvenirs = s.souvenirs || [];
  if (souvenirs.length) {
    host.append(el('section', { class: 'memory-chapter' },
      el('h3', { class: 'memory-chapter-title' }, '路上捡到的小东西'),
      el('p', { class: 'memory-souvenirs' }, souvenirs.join('　·　'))));
  }

  const visitors = s.visitor?.history || [];
  if (visitors.length) {
    const section = el('section', { class: 'memory-chapter memory-visitors' },
      el('h3', { class: 'memory-chapter-title' }, '来过院子的小客人'));
    visitors.slice(0, 8).forEach(visitor => {
      const detail = visitor.offeredItem
        ? `送了它「${visitor.offeredItem}」${visitor.liked ? '，它很喜欢。' : '。'}`
        : '在鸟屋旁坐了一会儿。';
      section.append(el('p', { class: 'memory-visitor' },
        el('strong', {}, visitor.name),
        el('span', {}, detail)
      ));
    });
    host.append(section);
  }
}
