// 回忆册：把已收到的明信片按目的地归档，并保存玩家备注。
import { $, el, toast } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';

let content = null;
const SHARE_LIMIT = 8;
const drawingFont = '"Kaiti SC", KaiTi, "Songti SC", serif';

function savedPostcards(s) {
  const ids = new Set(s.memorySaved);
  return [...s.traces, ...(s.outing.legacyMail ? content.traces : [])]
    .filter(t => t.type === 'postcard' && ids.has(t.id));
}

export function initMemoryBook(c) {
  content = c;
  $('#btnMemoryExport').addEventListener('click', async () => {
    const btn = $('#btnMemoryExport');
    btn.disabled = true;
    try { await exportLongImage(); }
    catch { toast('暂时无法生成长图，请稍后再试。'); }
    finally { btn.disabled = !savedPostcards(getState()).length && !getState().visitor.history.length; }
  });
  renderMemoryBook();
}

async function exportLongImage() {
  const s = getState();
  const postcards = savedPostcards(s).slice(0, SHARE_LIMIT).reverse();
  const visitors = s.visitor?.history || [];
  const width = 1200;
  const cardHeight = 720;
  const height = 360 + postcards.length * cardHeight + (visitors.length ? 260 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#F6EFE2';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(176,123,79,.08)';
  for (let y = 0; y < height; y += 34) ctx.fillRect(0, y, width, 1);
  ctx.fillStyle = '#4A3F35';
  ctx.font = `48px ${drawingFont}`;
  ctx.fillText('它的小日子', 82, 100);
  ctx.fillStyle = '#7A6B5B';
  ctx.font = `22px ${drawingFont}`;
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
    ctx.font = `28px ${drawingFont}`;
    ctx.fillText(card.title || '旅途明信片', 100, y + 440);
    ctx.fillStyle = '#7A6B5B';
    ctx.font = `22px ${drawingFont}`;
    drawWrapped(ctx, card.text || '', 100, y + 485, width - 200, 34);
    const note = s.memoryNotes?.[card.id];
    if (note) {
      ctx.fillStyle = '#B07B4F';
      ctx.font = `20px ${drawingFont}`;
      drawWrapped(ctx, `记：${note}`, 100, y + 615, width - 200, 30);
    }
    y += cardHeight;
  }

  if (visitors.length) {
    ctx.fillStyle = '#8E5F38';
    ctx.font = `28px ${drawingFont}`;
    ctx.fillText('来过院子的小客人', 82, y + 30);
    ctx.fillStyle = '#7A6B5B';
    ctx.font = `22px ${drawingFont}`;
    visitors.slice(0, 6).forEach((visitor, index) => {
      const detail = visitor.offeredItem ? `送了它「${visitor.offeredItem}」` : '在鸟屋旁坐了一会儿';
      ctx.fillText(`${visitor.name}　${detail}`, 100, y + 78 + index * 34);
    });
  }

  const link = document.createElement('a');
  link.download = '它的小日子-回忆册.png';
  const blob = await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Canvas export failed')), 'image/png'));
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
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
  const postcards = savedPostcards(s).reverse();
  $('#btnMemoryExport').disabled = !postcards.length && !s.visitor.history.length;

  host.append(el('p', { class: 'memory-year' }, '这一年 · 与小栗一起收下的风景'));
  if (postcards.length > SHARE_LIMIT) host.append(el('p', { class: 'memory-year' }, `分享长图包含最近 ${SHARE_LIMIT} 张；其余明信片仍留在回忆册。`));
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

  const read = new Set(s.tracesRead);
  const stories = s.traces.filter(t => t.type === 'story' && read.has(t.id)).sort((a, b) => a.chapter - b.chapter);
  if (stories.length) {
    const shelf = el('section', { class: 'memory-chapter' }, el('h3', { class: 'memory-chapter-title' }, '夹在回忆册里的手写信'));
    const total = content.storyArcs.reduce((sum, arc) => sum + arc.chapters.length, 0);
    shelf.append(el('p', { class: 'story-sequence' }, stories.length === total
      ? `折页湾的一年 · ${total} 封信已收齐。想来就来，小门开着。`
      : `折页湾的一年 · 已读 ${stories.length} / ${total} 封`));
    let first = 1;
    const groups = [];
    for (const arc of content.storyArcs) {
      const chapters = stories.filter(t => t.arcId === arc.id);
      const start = first;
      first += arc.chapters.length;
      if (!chapters.length) continue;
      const group = el('details', { class: 'story-arc' }, el('summary', {}, `${arc.title} · ${chapters.length}/${arc.chapters.length} 封`));
      if (chapters.length === arc.chapters.length) {
        group.append(el('p', { class: 'story-keepsake' }, `夹页小物 · ${arc.keepsake}`));
      }
      for (const chapter of chapters) {
        const reply = arc.chapters[chapter.chapter - 1]?.choices[chapter.reply];
        group.append(el('article', { class: 'story-letter' },
          el('h4', {}, `第 ${start + chapter.chapter - 1} 封 · ${chapter.title}`),
          el('p', { class: 'postcard-text' }, chapter.text),
          chapter.echo ? el('p', { class: 'story-echo' }, chapter.echo) : null,
          el('p', { class: 'postcard-sign' }, `—— ${chapter.from}`),
          reply ? el('p', { class: 'story-sequence' }, `你：${reply.label}`) : null,
          reply ? el('p', { class: 'postcard-text' }, reply.response) : null));
      }
      groups.push(group);
    }
    shelf.append(...groups.reverse());
    host.append(shelf);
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
