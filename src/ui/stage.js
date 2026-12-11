// 舞台：场景切换、小栗动作与世界布局。
import { $, spawnMotes } from '../core/util.js';
import { getState, dispatch, subscribe } from '../core/store.js';
import { pickBeat, awayLine, beatPose } from '../game/lifescript.js';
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
  window.setInterval(refreshAtmosphere, 60000);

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
  renderScene(); renderPurse(); renderMood();
}

function layoutWorld() {
  const stage = $('#stage'), world = $('#sceneWorld');
  if (!stage || !world) return;
  const w = stage.clientWidth, h = stage.clientHeight, r = 1024 / 1536;
  const ww = w / h < r ? h * r : w;
  const wh = w / h < r ? h : w / r;
  world.style.width = ww + 'px'; world.style.height = wh + 'px';
}

function actorTarget(sceneKey, beatId) {
  const bp = beatPose(beatId), s = getState();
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
    const mins = Math.max(1, Math.ceil((s.journey.returnAt - Date.now()) / 60000));
    $('#awayText').textContent = `它去${s.journey.destinationName}了 · 约 ${mins} 分钟后回来`;
  }
  const nuts = $('#nuts');
  if (s.scene === 'yard' && !away) {
    nuts.hidden = false;
    document.dispatchEvent(new Event('app:render-nuts'));
  } else { nuts.hidden = true; nuts.innerHTML = ''; }
  renderFurnitureSprites(s.scene);
  let beat = null;
  if (!away) {
    beat = pickBeat(content, s.life.beatId, s.scene);
    if (beat && beat.id !== s.life.beatId) dispatch({ type: 'SET_BEAT', beatId: beat.id });
    beat = beat || content.beats.find(b => b.id === getState().life.beatId);
    if (beat?.mood) setMood(beat.mood);
  }
  if (!away && beat) {
    const t = actorTarget(s.scene, beat.id);
    if (t.snap) actor.moveTo(t.anchor, t.pose); else actor.placeAt(t.anchor, t.pose);
  } else if (!away) actor.placeAt(sc.kuriAnchors[sc.kuriDefault], 'idle');
  $('#glimpseText').textContent = away ? awayLine(s.journey) : beat ? (beat.glimpse || '它在屋里待着。') : '它在院子里转悠。地上掉了几颗榛果。';
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('is-on', b.dataset.scene === s.scene));
  const main = $('#btnMain');
  if (s.scene === 'yard') {
    main.textContent = away ? '它出门了' : '收获榛果'; main.disabled = away ? '' : null;
    main.onclick = away ? null : () => document.dispatchEvent(new Event('app:harvest-all'));
  } else {
    main.textContent = away ? '给下次出门备好东西' : '准备行囊'; main.disabled = null;
    main.onclick = () => {
      $('#scrim').hidden = false; $('#sheetPack').hidden = false;
      document.dispatchEvent(new Event('app:render-pack'));
    };
  }
  $('#subActions').style.display = 'flex';
}

function renderMood() { $('#kuri').dataset.mood = getState().kuriMood; }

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
