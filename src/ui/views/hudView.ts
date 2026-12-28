import { PASSIVES, WEAPONS } from '../../game/catalog';
import type { CharacterId, HudSnapshot } from '../../game/types';
import { formatTime, ROMAN } from '../format';
import { renderGothicHeart, renderIcon, type HeartFillState } from '../icons';

export interface HudViewCallbacks {
  onToggleStudio: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onTriggerUltimate: () => void;
  onTriggerDodge: () => void;
  onReopenUpgrades: () => void;
}

export class HudView {
  private readonly hudEl: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly xpBarRole: HTMLElement;
  private readonly hudLvl: HTMLElement;
  private readonly hudKills: HTMLElement;
  private readonly hudGold: HTMLElement;
  private readonly hudTimer: HTMLElement;
  private readonly hudFps: HTMLElement;
  private readonly hudHpText: HTMLElement;
  private readonly hudHearts: HTMLElement;
  private readonly hudDodgeFill: HTMLElement;
  private readonly hudUltBtn: HTMLButtonElement;
  private readonly hudUltTouchBtn: HTMLButtonElement;
  private readonly hudUltFill: HTMLElement;
  private readonly hudUltText: HTMLElement;
  private readonly hudSlots: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossHpText: HTMLElement;
  private readonly bossHpFill: HTMLElement;
  private readonly bossIndicator: HTMLElement;
  private readonly bossIndicatorArrow: HTMLElement;
  private readonly bossIndicatorDist: HTMLElement;
  private readonly altarIndicator: HTMLElement;
  private readonly altarIndicatorDist: HTMLElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly lowHpVeil: HTMLElement;
  private readonly btnPendingUpgrade: HTMLButtonElement;
  private readonly pendingUpgradeLabel: HTMLElement;

  private lastSlotsSignature = '';
  private lastHeartsSignature = '';
  private lastHpValue = -1;
  private heartDamageTimer: number | null = null;

  constructor(root: HTMLElement, callbacks: HudViewCallbacks) {
    this.hudEl = root.querySelector<HTMLElement>('#hud')!;
    this.xpFill = root.querySelector<HTMLElement>('#xp-fill')!;
    this.xpBarRole = root.querySelector<HTMLElement>('#xp-bar-role')!;
    this.hudLvl = root.querySelector<HTMLElement>('#hud-lvl')!;
    this.hudKills = root.querySelector<HTMLElement>('#hud-kills')!;
    this.hudGold = root.querySelector<HTMLElement>('#hud-gold')!;
    this.hudTimer = root.querySelector<HTMLElement>('#hud-timer')!;
    this.hudFps = root.querySelector<HTMLElement>('#hud-fps')!;
    this.hudHpText = root.querySelector<HTMLElement>('#hud-hp-text')!;
    this.hudHearts = root.querySelector<HTMLElement>('#hud-hearts')!;
    this.hudDodgeFill = root.querySelector<HTMLElement>('#hud-dodge-fill')!;
    this.hudUltBtn = root.querySelector<HTMLButtonElement>('#hud-ult-btn')!;
    this.hudUltTouchBtn = root.querySelector<HTMLButtonElement>('#btn-hud-ult-touch')!;
    this.hudUltFill = root.querySelector<HTMLElement>('#hud-ult-fill')!;
    this.hudUltText = root.querySelector<HTMLElement>('#hud-ult-text')!;
    this.hudSlots = root.querySelector<HTMLElement>('#hud-slots')!;
    this.bossBar = root.querySelector<HTMLElement>('#boss-bar')!;
    this.bossName = root.querySelector<HTMLElement>('#boss-name')!;
    this.bossHpText = root.querySelector<HTMLElement>('#boss-hp-text')!;
    this.bossHpFill = root.querySelector<HTMLElement>('#boss-hp-fill')!;
    this.bossIndicator = root.querySelector<HTMLElement>('#boss-indicator')!;
    this.bossIndicatorArrow = root.querySelector<HTMLElement>('#boss-indicator-arrow')!;
    this.bossIndicatorDist = root.querySelector<HTMLElement>('#boss-indicator-dist')!;
    this.altarIndicator = root.querySelector<HTMLElement>('#altar-indicator')!;
    this.altarIndicatorDist = root.querySelector<HTMLElement>('#altar-indicator-dist')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-hud-mute')!;
    this.lowHpVeil = root.querySelector<HTMLElement>('#low-hp-veil')!;
    this.btnPendingUpgrade = root.querySelector<HTMLButtonElement>('#btn-hud-pending-upgrade')!;
    this.pendingUpgradeLabel = root.querySelector<HTMLElement>('#hud-pending-upgrade-label')!;

    root.querySelector('#btn-hud-studio')!.addEventListener('click', () => callbacks.onToggleStudio());
    root.querySelector('#btn-hud-fullscreen')!.addEventListener('click', () => callbacks.onToggleFullscreen());
    this.btnMute.addEventListener('click', () => callbacks.onToggleMute());
    root.querySelector('#btn-hud-pause')!.addEventListener('click', () => callbacks.onTogglePause());
    this.hudUltBtn.addEventListener('click', () => callbacks.onTriggerUltimate());
    this.hudUltTouchBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onTriggerUltimate();
    }, { passive: false });
    this.hudUltTouchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onTriggerUltimate();
    });
    root.querySelector('#btn-hud-dodge')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onTriggerDodge();
    }, { passive: false });
    root.querySelector('#btn-hud-dodge')?.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onTriggerDodge();
    });
    this.btnPendingUpgrade.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onReopenUpgrades();
    }, { passive: false });
    this.btnPendingUpgrade.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onReopenUpgrades();
    });
  }

  public setVisible(visible: boolean): void {
    this.hudEl.hidden = !visible;
    if (!visible) {
      this.lastSlotsSignature = '';
      this.lastHeartsSignature = '';
      this.lastHpValue = -1;
      this.lowHpVeil.style.setProperty('--low-hp', '0');
      this.lowHpVeil.dataset.critical = 'false';
      this.btnPendingUpgrade.hidden = true;
    }
  }

  public setCharacter(id: CharacterId): void {
    this.hudEl.dataset.char = id;
    this.hudUltBtn.dataset.char = id;
  }

  public syncMuteButton(muted: boolean): void {
    this.btnMute.innerHTML = renderIcon(muted ? 'sound_off' : 'sound_on', 16);
  }

  public update(snap: HudSnapshot): void {
    const xpPct = Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpNext)) * 100));
    this.xpFill.style.width = `${xpPct}%`;
    this.xpBarRole.setAttribute('aria-valuenow', String(xpPct));

    this.hudLvl.textContent = `NV ${snap.level}`;
    this.hudKills.textContent = String(snap.kills);
    this.hudGold.textContent = String(snap.gold);
    this.hudTimer.textContent = formatTime(snap.elapsed);
    this.hudFps.textContent = `${snap.fps} FPS`;

    if (snap.pendingUpgrades > 0) {
      this.btnPendingUpgrade.hidden = false;
      this.pendingUpgradeLabel.textContent =
        snap.pendingUpgrades === 1
          ? 'Mejora lista (1)'
          : `Mejoras listas (${snap.pendingUpgrades})`;
    } else {
      this.btnPendingUpgrade.hidden = true;
    }

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    this.updateHearts(snap.hp, snap.maxHp);
    this.hudHpText.textContent = `${snap.hp} / ${snap.maxHp}`;
    this.hudDodgeFill.style.width = `${Math.round(snap.dodgeReady * 100)}%`;

    // Sensación de vida crítica: desaturación grisácea y viñeteado pulsante por debajo del 38% de HP
    const lowIntensity = hpPct < 38 ? Math.min(1, (38 - hpPct) / 28) : 0;
    this.lowHpVeil.style.setProperty('--low-hp', lowIntensity.toFixed(3));
    this.lowHpVeil.dataset.critical = lowIntensity > 0.02 ? 'true' : 'false';

    this.hudUltFill.style.width = `${snap.ultCharge}%`;
    const ultReady = snap.ultCharge >= 100;
    this.hudUltBtn.classList.toggle('ds-ult-frame--ready', ultReady);
    this.hudUltTouchBtn.hidden = !ultReady;
    this.hudUltBtn.title = ultReady
      ? `Perihelio al 100% — Pulsa [Q] para activar ${snap.ultName}`
      : `Perihelio (${snap.ultCharge}%) — Se carga al abatir enemigos`;
    this.hudUltText.textContent = ultReady
      ? `✦ PERIHELIO [Q] · LISTA ✦`
      : `PERIHELIO ${snap.ultCharge}%`;

    this.updateAltarDisplay(snap);
    this.updateBossDisplay(snap);
    this.updateSlots(snap);
  }

  private updateHearts(hp: number, maxHp: number): void {
    const safeMax = Math.max(20, maxHp);
    const totalHearts = Math.max(1, Math.min(12, Math.ceil(safeMax / 20)));
    const hpPerHeart = safeMax / totalHearts;
    const states: HeartFillState[] = [];
    let filledUnits = 0;

    for (let i = 0; i < totalHearts; i++) {
      const rem = hp - i * hpPerHeart;
      if (rem >= hpPerHeart * 0.72) {
        states.push('full');
        filledUnits += 1;
      } else if (rem >= hpPerHeart * 0.22) {
        states.push('half');
        filledUnits += 0.5;
      } else {
        states.push('empty');
      }
    }

    const isCritical = hp > 0 && filledUnits <= 1.5;
    const tookDamage = this.lastHpValue >= 0 && hp < this.lastHpValue;
    this.lastHpValue = hp;

    const sig = `${states.join(',')}|${isCritical ? 1 : 0}`;
    if (sig !== this.lastHeartsSignature) {
      this.lastHeartsSignature = sig;
      this.hudHearts.setAttribute('aria-valuemax', String(Math.round(safeMax)));
      this.hudHearts.setAttribute('aria-valuenow', String(Math.max(0, Math.round(hp))));
      this.hudHearts.dataset.critical = isCritical ? 'true' : 'false';
      this.hudHearts.innerHTML = states
        .map((st, idx) => {
          const isLastActive = isCritical && st !== 'empty' && (idx === states.length - 1 || states[idx + 1] === 'empty');
          return `<span class="hud-heart hud-heart--${st}${isLastActive ? ' hud-heart--pulse' : ''}">${renderGothicHeart(st, idx)}</span>`;
        })
        .join('');
    }

    if (tookDamage) {
      this.hudHearts.classList.remove('hud-hearts--hit');
      void this.hudHearts.offsetWidth;
      this.hudHearts.classList.add('hud-hearts--hit');
      if (this.heartDamageTimer !== null) window.clearTimeout(this.heartDamageTimer);
      this.heartDamageTimer = window.setTimeout(() => {
        this.heartDamageTimer = null;
        this.hudHearts.classList.remove('hud-hearts--hit');
      }, 220);
    }
  }

  private updateAltarDisplay(snap: HudSnapshot): void {
    if (snap.altar && snap.altar.offscreen) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const angle = Math.atan2(snap.altar.screenY - cy, snap.altar.screenX - cx);
      const padX = w * 0.5 - 56;
      const padY = h * 0.5 - 64;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tx = Math.abs(cos) > 1e-4 ? padX / Math.abs(cos) : Infinity;
      const ty = Math.abs(sin) > 1e-4 ? padY / Math.abs(sin) : Infinity;
      const t = Math.min(tx, ty);
      this.altarIndicator.hidden = false;
      this.altarIndicator.style.left = `${cx + cos * t}px`;
      this.altarIndicator.style.top = `${cy + sin * t}px`;
      this.altarIndicatorDist.textContent = `${snap.altar.dist}m`;
    } else {
      this.altarIndicator.hidden = true;
    }
  }

  private updateBossDisplay(snap: HudSnapshot): void {
    if (!snap.boss) {
      this.bossBar.hidden = true;
      this.bossIndicator.hidden = true;
      return;
    }

    this.bossBar.hidden = false;
    this.bossName.textContent = snap.boss.name.toUpperCase();
    const bPct = Math.max(0, Math.min(100, (snap.boss.hp / Math.max(1, snap.boss.maxHp)) * 100));
    this.bossHpFill.style.width = `${bPct}%`;
    this.bossHpText.textContent = `${Math.ceil(bPct)}%`;

    if (snap.boss.offscreen) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const angle = Math.atan2(snap.boss.screenY - cy, snap.boss.screenX - cx);
      const padX = w * 0.5 - 56;
      const padY = h * 0.5 - 64;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tx = Math.abs(cos) > 1e-4 ? padX / Math.abs(cos) : Infinity;
      const ty = Math.abs(sin) > 1e-4 ? padY / Math.abs(sin) : Infinity;
      const t = Math.min(tx, ty);
      this.bossIndicator.hidden = false;
      this.bossIndicator.style.left = `${cx + cos * t}px`;
      this.bossIndicator.style.top = `${cy + sin * t}px`;
      this.bossIndicatorArrow.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
      this.bossIndicatorDist.textContent = `${snap.boss.dist}m`;
    } else {
      this.bossIndicator.hidden = true;
    }
  }

  private updateSlots(snap: HudSnapshot): void {
    const signature =
      snap.weapons.map((w) => `${w.id}:${w.level}:${w.evolved ? 1 : 0}`).join('|') +
      '#' +
      snap.passives.map((p) => `${p.id}:${p.level}`).join('|');

    if (signature === this.lastSlotsSignature) return;
    this.lastSlotsSignature = signature;

    this.hudSlots.innerHTML = '';
    for (const w of snap.weapons) {
      const def = WEAPONS[w.id];
      const isMaxed = w.evolved || w.level >= w.maxLevel;
      const el = document.createElement('div');
      el.className = `slot ${w.evolved ? 'slot--evolved' : isMaxed ? 'slot--maxed' : ''}`;
      el.tabIndex = 0;
      const statusText = w.evolved
        ? 'EVOLUCIONADA · NIVEL MÁXIMO'
        : isMaxed
          ? `ARMA · NV ${w.level}/${w.maxLevel} (MÁXIMO)`
          : `ARMA · NV ${w.level}/${w.maxLevel}`;
      const desc = w.evolved ? (def.evolvedDescription ?? def.description) : def.description;
      const badgeText = w.evolved ? '★' : isMaxed ? 'MÁX' : (ROMAN[w.level] ?? String(w.level));
      el.innerHTML = `
        ${renderIcon(w.icon, 18)}
        <span class="slot__lvl">${badgeText}</span>
        <div class="slot__tooltip" role="tooltip">
          <div class="slot__tooltip-title">${w.name}</div>
          <div class="slot__tooltip-meta ${isMaxed ? 'slot__tooltip-meta--max' : ''}">${statusText}</div>
          <div class="slot__tooltip-desc">${desc}</div>
        </div>
      `;
      this.hudSlots.appendChild(el);
    }
    for (const p of snap.passives) {
      const def = PASSIVES[p.id];
      const isMaxed = p.level >= p.maxLevel;
      const el = document.createElement('div');
      el.className = `slot ${isMaxed ? 'slot--maxed' : ''}`;
      el.tabIndex = 0;
      const statusText = isMaxed
        ? `RELIQUIA · NV ${p.level}/${p.maxLevel} (MÁXIMO)`
        : `RELIQUIA · NV ${p.level}/${p.maxLevel}`;
      const badgeText = isMaxed ? 'MÁX' : (ROMAN[p.level] ?? String(p.level));
      el.innerHTML = `
        ${renderIcon(p.icon, 18)}
        <span class="slot__lvl">${badgeText}</span>
        <div class="slot__tooltip" role="tooltip">
          <div class="slot__tooltip-title">${p.name}</div>
          <div class="slot__tooltip-meta ${isMaxed ? 'slot__tooltip-meta--max' : ''}">${statusText}</div>
          <div class="slot__tooltip-desc">${def.description}</div>
        </div>
      `;
      this.hudSlots.appendChild(el);
    }
  }
}
