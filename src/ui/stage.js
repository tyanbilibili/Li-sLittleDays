// 舞台：场景切换、小栗动作与世界布局。
import { $, spawnMotes } from '../core/util.js';
import { getState, dispatch, subscribe } from '../core/store.js';
import { currentSlot, pickBeat, awayLine, beatPose } from '../game/lifescript.js';
import { seasonOf, phaseOf, atmosphereText } from '../game/season.js';
import { renderFurnitureSprites, interactAnchor, furnitureOf } from './decor.js';
import * as actor from './actor.js';

let content = null;
const SPRITES = { idle: 'art/character/kuri-idle.png', happy: 'art/character/kuri-happy.png' };

export function initStage(c) {
  content = c;
  spawnMotes($('#motes'), 9);
  layoutWorld();
  window.addEventListener('resize', layoutWorld);
  refreshAtmosphere();
  const sceneTime = () => `${new Date().toDateString()}:${currentSlot()}`;
  let lastSlot = sceneTime();
  const updateClock = () => {
    refreshAtmosphere();
    const slot = sceneTime();
    if (slot !== lastSlot) { lastSlot = slot; renderScene(); }
  };
  window.setInterval(updateClock, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateClock(); });

  document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => {
    const scene = btn.dataset.scene;
    if (scene === 'mail') {
      $('#panelMail').hidden = false;
      document.dispatchEvent(new Event('app:open-mail'));
    } else if (scene === 'shop') {
      $('#panelShop').hidden = false;
      document.dispatchEvent(new CustomEvent('app:open-shop', { detail: { tab: 'bento' } }));
    } else if (scene === 'memory') {
      $('#panelMemory').hidden = false;
      document.dispatchEvent(new Event('app:open-memory'));
    } else dispatch({ type: 'SET_SCENE', scene });
  }));

  $('#kuri').style.pointerEvents = 'auto';
  $('#kuri').addEventListener('click', () => {
    actor.react();
    setMood('happy');
    setTimeout(() => { if (getState().kuriMood === 'happy') setMood('idle'); }, 2600);
  });
  subscribe((state, action) => {
    if (['SET_SCENE', 'RESET', 'DEPART', 'ARRIVE', 'PLACE_FURNITURE', 'REMOVE_FURNITURE'].includes(action.type)) renderScene();
    if (['SCHEDULE_OUTING', 'CANCEL_OUTING', 'DELIVER_TRACES', 'MARK_READ'].includes(action.type)) renderMainAction();
    if (action.type === 'MARK_READ' && action.id.startsWith('story:') && state.scene === 'home' && !state.journey.active) renderScene();
    if (action.type === 'SET_MOOD') renderMood();
    if (['HARVEST', 'CLAIM_MAIL', 'BUY', 'ARRIVE'].includes(action.type)) renderPurse();
    if (['LEAVE_GIFT', 'SAY'].includes(action.type)) {
      actor.react();
      setMood('happy');
      setTimeout(() => { if (getState().kuriMood === 'happy') setMood('idle'); }, 2600);
    }
  });
  document.addEventListener('app:furniture-placed', e => {
    const item = e.detail, s = getState();
    if (s.journey.active || item.area !== s.scene || Math.random() > 0.35) return;
    const a = interactAnchor(item);
    if (!a) return;
    setTimeout(() => {
      if (getState().journey.active) return;
      actor.moveTo({ ...a, facing: a.facing }, 'peek');
      setTimeout(() => { if (!getState().journey.active) renderScene(); }, 3200);
    }, 900);
  });
  renderScene(); renderPurse();
}

function layoutWorld() {
  const stage = $('#stage'), world = $('#sceneWorld');
  if (!stage || !world) return;
  const w = stage.clientWidth, h = stage.clientHeight, r = 1024 / 1536;
  if (!w || !h) return;
  const ww = w / h < r ? h * r : w;
  const wh = w / h < r ? h : w / r;
  world.style.width = ww + 'px'; world.style.height = wh + 'px';
  world.style.setProperty('--actor-inset', `${Math.max(0, (ww - w) / 2) + 6}px`);
  world.style.setProperty('--world-h', `${wh}px`);
}

function actorTarget(sceneKey, beat) {
  const bp = beatPose(beat), s = getState();
  if (bp.at?.startsWith('furn.')) {
    const item = furnitureOf(bp.at);
    if (item && (s.decor[item.area] || []).includes(item.id) && item.area === sceneKey) {
      return { anchor: interactAnchor(item), pose: bp.pose, snap: true };
    }
  }
  const sc = content.scenes[sceneKey] || content.scenes.home;
  let key = sc.kuriDefault;
  if (bp.at?.includes(':')) {
    const [as, ak] = bp.at.split(':');
    if (as === sceneKey && sc.kuriAnchors[ak]) key = ak;
  }
  return { anchor: sc.kuriAnchors[key] || sc.kuriAnchors[sc.kuriDefault], pose: bp.scene === sceneKey ? bp.pose : 'idle', snap: false };
}

function renderScene() {
  const s = getState(), sc = content.scenes[s.scene] || content.scenes.home;
  layoutWorld();
  const img = $('#sceneImg'); img.style.opacity = '0';
  setTimeout(() => { img.style.backgroundImage = `url("${sc.art}")`; img.style.opacity = '1'; }, 120);
  const away = s.journey.active;
  $('#kuri').classList.toggle('is-away', away);
  $('#awayBadge').hidden = !away;
  if (away) {
    $('#awayText').textContent = '小栗出门了 · 有空再来看看信箱';
  }
  const nuts = $('#nuts');
  if (s.scene === 'yard') {
    nuts.hidden = false;
    document.dispatchEvent(new Event('app:render-nuts'));
  } else { nuts.hidden = true; nuts.innerHTML = ''; }
  renderFurnitureSprites(s.scene);
  const beat = away ? null : pickBeat(content, s.scene);
  if (beat?.mood && s.kuriMood !== beat.mood) renderMood(beat.mood);
  if (!away && beat) {
    const t = actorTarget(s.scene, beat);
    if (t.snap) actor.moveTo(t.anchor, t.pose); else actor.placeAt(t.anchor, t.pose);
  } else if (!away) actor.placeAt(sc.kuriAnchors[sc.kuriDefault], 'idle');
  $('#glimpseText').textContent = away ? awayLine() : beat ? (beat.glimpse || '它在屋里待着。') : '它在院子里转悠。地上掉了几颗榛果。';
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('is-on', b.dataset.scene === s.scene));
  renderMainAction();
  $('#subActions').style.display = 'flex';
}

function renderMainAction() {
  const s = getState();
  const main = $('#btnMain');
  const unreadPostcard = s.traces.some(t => t.type === 'postcard' && !s.tracesRead.includes(t.id));
  main.disabled = false;
  if (s.scene === 'yard') {
    main.textContent = '收获榛果';
    main.onclick = () => document.dispatchEvent(new Event('app:harvest-all'));
  } else if (unreadPostcard && !s.memorySaved.length) {
    main.textContent = '小栗寄来明信片了';
    main.onclick = () => document.querySelector('.nav-item[data-scene="mail"]').click();
  } else {
    main.textContent = s.outing.departAt ? '看看桌上的便当'
      : s.journey.active ? '给下次出门留便当' : '给小栗留份便当';
    main.onclick = () => {
      $('#scrim').hidden = false; $('#sheetPack').hidden = false;
      document.dispatchEvent(new Event('app:render-pack'));
    };
  }
}

function renderMood(mood = getState().kuriMood) { $('#kuri').dataset.mood = mood; }

function refreshAtmosphere() {
  const now = new Date();
  const season = seasonOf(now);
  const phase = phaseOf(now);
  const app = $('#app');
  if (!app) return;
  app.dataset.season = season.key;
  app.dataset.phase = phase.key;
  $('#seasonMark').textContent = atmosphereText(now);
}

export function setMood(mood) { dispatch({ type: 'SET_MOOD', mood }); }
export function renderPurse() {
  const c = getState().currencies;
  $('#hazelnutCount').textContent = String(c.hazelnut); $('#amberCount').textContent = String(c.amber);
}
export function mountSprite() { $('#kuriSprite').src = SPRITES.idle; }
