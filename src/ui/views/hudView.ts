import { getLang, getPassiveText, getWeaponText, t } from '../../game/i18n';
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
  private readonly bossIndicatorIcon: HTMLElement;
  private readonly bossIndicatorDist: HTMLElement;
  private readonly bossIndicatorTag: HTMLElement;
  private readonly altarIndicator: HTMLElement;
  private readonly altarIndicatorArrow: HTMLElement;
  private readonly altarIndicatorDist: HTMLElement;
  private readonly portalIndicator: HTMLElement;
  private readonly portalIndicatorArrow: HTMLElement;
  private readonly portalIndicatorIcon: HTMLElement;
  private readonly portalIndicatorDist: HTMLElement;
  private readonly portalIndicatorTag: HTMLElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly lowHpVeil: HTMLElement;
  private readonly btnPendingUpgrade: HTMLButtonElement;
  private readonly pendingUpgradeLabel: HTMLElement;

  private lastSlotsSignature = '';
  private lastHeartsSignature = '';
  private lastBossIndicatorKind = '';
  private lastPortalIndicatorKind = '';
  private lastHpValue = -1;
  private heartDamageTimer: number | null = null;
  private readonly weaponCdEls = new Map<string, { slot: HTMLElement; ring: SVGCircleElement }>();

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
    this.bossIndicatorIcon = root.querySelector<HTMLElement>('#boss-indicator-icon')!;
    this.bossIndicatorDist = root.querySelector<HTMLElement>('#boss-indicator-dist')!;
    this.bossIndicatorTag = root.querySelector<HTMLElement>('#boss-indicator-tag')!;
    this.altarIndicator = root.querySelector<HTMLElement>('#altar-indicator')!;
    this.altarIndicatorArrow = root.querySelector<HTMLElement>('#altar-indicator-arrow')!;
    this.altarIndicatorDist = root.querySelector<HTMLElement>('#altar-indicator-dist')!;
    this.portalIndicator = root.querySelector<HTMLElement>('#portal-indicator')!;
    this.portalIndicatorArrow = root.querySelector<HTMLElement>('#portal-indicator-arrow')!;
    this.portalIndicatorIcon = root.querySelector<HTMLElement>('#portal-indicator-icon')!;
    this.portalIndicatorDist = root.querySelector<HTMLElement>('#portal-indicator-dist')!;
    this.portalIndicatorTag = root.querySelector<HTMLElement>('#portal-indicator-tag')!;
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

    this.hudLvl.textContent = t('hud_lvl', { lvl: snap.level });
    this.hudKills.textContent = String(snap.kills);
    this.hudGold.textContent = String(snap.gold);
    this.hudTimer.textContent = formatTime(snap.elapsed);
    this.hudFps.textContent = `${snap.fps} FPS`;

    if (snap.pendingUpgrades > 0) {
      this.btnPendingUpgrade.hidden = false;
      this.pendingUpgradeLabel.textContent =
        snap.pendingUpgrades === 1
          ? t('hud_upgrade_one')
          : t('hud_upgrade_many', { count: snap.pendingUpgrades });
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
      ? t('hud_ult_title_ready', { name: snap.ultName })
      : t('hud_ult_title_charging', { pct: snap.ultCharge });
    this.hudUltText.textContent = ultReady
      ? t('hud_ult_ready')
      : t('hud_ult_pct', { pct: snap.ultCharge });

    this.updateAltarDisplay(snap);
    this.updatePortalDisplay(snap);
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

  private placeEdgeIndicator(el: HTMLElement, arrowEl: HTMLElement, dx: number, dy: number): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.5;
    // Dirección real desde el jugador al objetivo en el plano de juego (+X derecha, +Y abajo),
    // inmune a inversiones de perspectiva cuando el objetivo queda detrás de la cámara 3D.
    const angle = Math.atan2(dy, dx);
    const padX = Math.max(40, w * 0.5 - 58);
    const padY = Math.max(48, h * 0.5 - 74);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = Math.abs(cos) > 1e-4 ? padX / Math.abs(cos) : Infinity;
    const ty = Math.abs(sin) > 1e-4 ? padY / Math.abs(sin) : Infinity;
    const t = Math.min(tx, ty);
    el.hidden = false;
    el.style.left = `${cx + cos * t}px`;
    el.style.top = `${cy + sin * t}px`;
    arrowEl.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
  }

  private updateAltarDisplay(snap: HudSnapshot): void {
    if (snap.altar && snap.altar.offscreen) {
      this.placeEdgeIndicator(this.altarIndicator, this.altarIndicatorArrow, snap.altar.dx, snap.altar.dy);
      this.altarIndicatorDist.textContent = `${snap.altar.dist}m`;
    } else {
      this.altarIndicator.hidden = true;
    }
  }

  private updatePortalDisplay(snap: HudSnapshot): void {
    if (snap.portal && snap.portal.offscreen) {
      const kindKey = `${snap.portal.kind}:${getLang()}`;
      if (kindKey !== this.lastPortalIndicatorKind) {
        this.lastPortalIndicatorKind = kindKey;
        this.portalIndicator.dataset.kind = snap.portal.kind;
        this.portalIndicatorIcon.innerHTML = renderIcon(snap.portal.kind === 'portal' ? 'portal' : 'eclipse', 16);
        this.portalIndicatorTag.textContent = t(snap.portal.kind === 'portal' ? 'hud_tag_portal' : 'hud_tag_pillar');
      }
      this.placeEdgeIndicator(this.portalIndicator, this.portalIndicatorArrow, snap.portal.dx, snap.portal.dy);
      this.portalIndicatorDist.textContent = `${snap.portal.dist}m`;
    } else {
      this.portalIndicator.hidden = true;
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
      const bossKey = `${snap.boss.kind}:${getLang()}`;
      if (bossKey !== this.lastBossIndicatorKind) {
        this.lastBossIndicatorKind = bossKey;
        this.bossIndicator.dataset.kind = snap.boss.kind;
        this.bossIndicatorIcon.innerHTML = renderIcon(snap.boss.kind === 'miniboss' ? 'miniboss' : 'skull', 16);
        this.bossIndicatorTag.textContent = t(snap.boss.kind === 'miniboss' ? 'hud_tag_miniboss' : 'hud_tag_boss');
      }
      this.placeEdgeIndicator(this.bossIndicator, this.bossIndicatorArrow, snap.boss.dx, snap.boss.dy);
      this.bossIndicatorDist.textContent = `${snap.boss.dist}m`;
    } else {
      this.bossIndicator.hidden = true;
    }
  }

  private updateSlots(snap: HudSnapshot): void {
    const signature =
      getLang() +
      '@' +
      snap.weapons.map((w) => `${w.id}:${w.level}:${w.evolved ? 1 : 0}`).join('|') +
      '#' +
      snap.passives.map((p) => `${p.id}:${p.level}`).join('|');

    if (signature !== this.lastSlotsSignature) {
      this.lastSlotsSignature = signature;
      this.weaponCdEls.clear();
      this.hudSlots.innerHTML = '';

      const cdCircumference = 2 * Math.PI * 15; // r=15 en viewBox 36x36 (~94.25)

      for (const w of snap.weapons) {
        const def = getWeaponText(w.id);
        const isMaxed = w.evolved || w.level >= w.maxLevel;
        const el = document.createElement('div');
        el.className = `slot ${w.evolved ? 'slot--evolved' : isMaxed ? 'slot--maxed' : ''}`;
        el.tabIndex = 0;
        const statusText = w.evolved
          ? t('hud_slot_evolved')
          : isMaxed
            ? t('hud_slot_weapon_max', { lvl: w.level, max: w.maxLevel })
            : t('hud_slot_weapon', { lvl: w.level, max: w.maxLevel });
        const desc = w.evolved ? (def.evolvedDescription ?? def.description) : def.description;
        const name = w.evolved ? (def.evolvedName ?? def.name) : def.name;
        const badgeText = w.evolved ? '★' : isMaxed ? t('hud_slot_max_badge') : (ROMAN[w.level] ?? String(w.level));
        el.innerHTML = `
          <svg class="slot__cd-svg" viewBox="0 0 36 36" aria-hidden="true">
            <circle class="slot__cd-track" cx="18" cy="18" r="15" />
            <circle class="slot__cd-ring" cx="18" cy="18" r="15" stroke-dasharray="${cdCircumference.toFixed(2)}" stroke-dashoffset="${cdCircumference.toFixed(2)}" />
          </svg>
          ${renderIcon(w.icon, 18)}
          <span class="slot__lvl">${badgeText}</span>
          <div class="slot__tooltip" role="tooltip">
            <div class="slot__tooltip-title">${name}</div>
            <div class="slot__tooltip-meta ${isMaxed ? 'slot__tooltip-meta--max' : ''}">${statusText}</div>
            <div class="slot__tooltip-desc">${desc}</div>
          </div>
        `;
        const ring = el.querySelector<SVGCircleElement>('.slot__cd-ring')!;
        this.weaponCdEls.set(w.id, { slot: el, ring });
        this.hudSlots.appendChild(el);
      }
      for (const p of snap.passives) {
        const def = getPassiveText(p.id);
        const isMaxed = p.level >= p.maxLevel;
        const el = document.createElement('div');
        el.className = `slot ${isMaxed ? 'slot--maxed' : ''}`;
        el.tabIndex = 0;
        const statusText = isMaxed
          ? t('hud_slot_passive_max', { lvl: p.level, max: p.maxLevel })
          : t('hud_slot_passive', { lvl: p.level, max: p.maxLevel });
        const badgeText = isMaxed ? t('hud_slot_max_badge') : (ROMAN[p.level] ?? String(p.level));
        el.innerHTML = `
          ${renderIcon(p.icon, 18)}
          <span class="slot__lvl">${badgeText}</span>
          <div class="slot__tooltip" role="tooltip">
            <div class="slot__tooltip-title">${def.name}</div>
            <div class="slot__tooltip-meta ${isMaxed ? 'slot__tooltip-meta--max' : ''}">${statusText}</div>
            <div class="slot__tooltip-desc">${def.description}</div>
          </div>
        `;
        this.hudSlots.appendChild(el);
      }
    }

    // Actualizar el circulito de CD de cada arma sin reconstruir el DOM
    const cdCircumference = 2 * Math.PI * 15;
    for (const w of snap.weapons) {
      const entry = this.weaponCdEls.get(w.id);
      if (!entry) continue;
      const ratio = w.cdRatio;
      const onCd = ratio > 0.02;
      entry.slot.dataset.cd = onCd ? 'true' : 'false';
      entry.ring.style.strokeDashoffset = (cdCircumference * (1 - ratio)).toFixed(2);
    }
  }
}
