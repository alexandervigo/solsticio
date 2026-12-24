import type { HudSnapshot } from '../../game/types';
import { formatTime, ROMAN } from '../format';
import { renderIcon } from '../icons';

export interface HudViewCallbacks {
  onToggleStudio: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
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
  private readonly hudHpFill: HTMLElement;
  private readonly hudDodgeFill: HTMLElement;
  private readonly hudSlots: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossHpText: HTMLElement;
  private readonly bossHpFill: HTMLElement;
  private readonly bossIndicator: HTMLElement;
  private readonly bossIndicatorArrow: HTMLElement;
  private readonly bossIndicatorDist: HTMLElement;
  private readonly btnMute: HTMLButtonElement;

  private lastSlotsSignature = '';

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
    this.hudHpFill = root.querySelector<HTMLElement>('#hud-hp-fill')!;
    this.hudDodgeFill = root.querySelector<HTMLElement>('#hud-dodge-fill')!;
    this.hudSlots = root.querySelector<HTMLElement>('#hud-slots')!;
    this.bossBar = root.querySelector<HTMLElement>('#boss-bar')!;
    this.bossName = root.querySelector<HTMLElement>('#boss-name')!;
    this.bossHpText = root.querySelector<HTMLElement>('#boss-hp-text')!;
    this.bossHpFill = root.querySelector<HTMLElement>('#boss-hp-fill')!;
    this.bossIndicator = root.querySelector<HTMLElement>('#boss-indicator')!;
    this.bossIndicatorArrow = root.querySelector<HTMLElement>('#boss-indicator-arrow')!;
    this.bossIndicatorDist = root.querySelector<HTMLElement>('#boss-indicator-dist')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-hud-mute')!;

    root.querySelector('#btn-hud-studio')!.addEventListener('click', () => callbacks.onToggleStudio());
    this.btnMute.addEventListener('click', () => callbacks.onToggleMute());
    root.querySelector('#btn-hud-pause')!.addEventListener('click', () => callbacks.onTogglePause());
  }

  public setVisible(visible: boolean): void {
    this.hudEl.hidden = !visible;
    if (!visible) this.lastSlotsSignature = '';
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

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    this.hudHpFill.style.width = `${hpPct}%`;
    this.hudHpText.textContent = `${snap.hp} / ${snap.maxHp}`;
    this.hudDodgeFill.style.width = `${Math.round(snap.dodgeReady * 100)}%`;

    this.updateBossDisplay(snap);
    this.updateSlots(snap);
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
      const el = document.createElement('div');
      el.className = `slot ${w.evolved ? 'slot--evolved' : ''}`;
      el.title = `${w.name} (${w.evolved ? 'Evolucionada' : `Rango ${ROMAN[w.level] ?? w.level}`})`;
      el.innerHTML = `${renderIcon(w.icon, 18)}<span class="slot__lvl">${w.evolved ? '★' : (ROMAN[w.level] ?? w.level)}</span>`;
      this.hudSlots.appendChild(el);
    }
    for (const p of snap.passives) {
      const el = document.createElement('div');
      el.className = 'slot';
      el.title = `${p.name} (Rango ${ROMAN[p.level] ?? p.level})`;
      el.innerHTML = `${renderIcon(p.icon, 18)}<span class="slot__lvl">${ROMAN[p.level] ?? p.level}</span>`;
      this.hudSlots.appendChild(el);
    }
  }
}
