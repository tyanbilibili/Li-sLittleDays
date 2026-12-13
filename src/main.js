// 《它的小日子》— 正式版
import { initStage, mountSprite, renderPurse } from './ui/stage.js';
import { dispatch, saveNow, subscribe } from './core/store.js';
import { initYard } from './ui/yard.js';
import { initPack } from './ui/pack.js';
import { initShop } from './ui/shop.js';
import { initDecor, openVisitorSheet, renderVisitorInvite } from './ui/decor.js';
import { initStories } from './game/stories.js';
import { initJourney } from './ui/journey.js';
import { initMailbox, renderCounts, renderList as renderMailList } from './ui/mailbox.js';
import { initMemoryBook, renderMemoryBook } from './ui/memorybook.js';
import { initInteract } from './ui/interact.js';
import { initCloud } from './ui/cloud.js';
import { initSaveFiles } from './ui/savefiles.js';

async function boot() {
  async function load(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}：${response.status}`);
    return response.json();
  }
  const [content, expansion] = await Promise.all([load('content/demo.json'), load('content/stories.json')]);
  content.beats.push(...expansion.daily);
  content.storyArcs = expansion.arcs;
  for (const destination of content.journey.destinations) {
    const writing = expansion.travel[destination.id];
    if (!writing) continue;
    destination.postcards[0].texts.push(...writing.postcards);
    destination.returnNotes = writing.returnNotes;
  }

  initSaveFiles();
  saveNow();
  mountSprite();
  initMailbox(content);
  initCloud(renderCounts);
  initMemoryBook(content);
  initInteract(content);
  initPack(content);
  initDecor(content);
  initShop(content);
  initYard(content);
  initJourney(content);
  initStage(content);

  document.querySelector('#btnWelcome')?.addEventListener('click', () => {
    openVisitorSheet();
  });

  document.querySelector('#btnVisitorGoodbye')?.addEventListener('click', () => {
    dispatch({ type: 'DISMISS_VISITOR' });
    document.querySelector('#scrim').hidden = true;
    document.querySelector('#sheetVisitor').hidden = true;
  });

  document.addEventListener('app:open-memory', renderMemoryBook);
  subscribe((state, action) => {
    if (['HARVEST', 'BUY', 'CLAIM_MAIL', 'ARRIVE', 'RESET'].includes(action.type)) renderPurse();
    if (['DELIVER_TRACES', 'STORY_DELIVERED', 'ARRIVE', 'MARK_READ', 'CLAIM_MAIL', 'SAVE_MEMORY_CARD', 'WELCOME_VISITOR', 'FEED_VISITOR', 'DISMISS_VISITOR'].includes(action.type)) {
      renderCounts();
      if (!document.querySelector('#panelMail').hidden) renderMailList();
      if (!document.querySelector('#panelMemory').hidden && !document.activeElement?.matches('.memory-note')) renderMemoryBook();
    }
    if (['VISITOR_ARRIVE', 'WELCOME_VISITOR', 'FEED_VISITOR', 'DISMISS_VISITOR', 'RESET'].includes(action.type)) {
      renderVisitorInvite();
      if (['WELCOME_VISITOR', 'FEED_VISITOR'].includes(action.type)) renderPurse();
    }
  });

  initStories(content);
  renderCounts();
  renderVisitorInvite();

  document.body.animate(
    [{ opacity: 0 }, { opacity: 1 }],
    { duration: 520, easing: 'ease-out' }
  );
}

boot().catch(err => {
  console.error(err);
  const app = document.getElementById('app');
  if (app) {
    app.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'boot-error';
    const message = document.createElement('p');
    message.textContent = '今天的小日子还没准备好。';
    const detail = document.createElement('small');
    detail.textContent = '请再试一次。';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-solid';
    retry.textContent = '重新加载';
    retry.addEventListener('click', () => location.reload());
    box.append(message, detail, retry);
    app.append(box);
  }
});
