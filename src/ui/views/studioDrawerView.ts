import { CHARACTER_MAP, WEAPONS, getHeroSkins, getSkinDef } from '../../game/catalog';
import { getWeaponText, t } from '../../game/i18n';
import type { EnemyKind } from '../../game/core/entities';
import type { CharacterId, HudSnapshot, WeaponId } from '../../game/types';

export interface StudioDrawerCallbacks {
  getSelectedChar: () => CharacterId;
  getSelectedSkin: (id: CharacterId) => string;
  onSwitchHero: (id: CharacterId) => void;
  onSelectSkin: (skinId: string) => void;
  onTriggerRoll: () => void;
  onTriggerAttack: () => void;
  onToggleWeapon: (wId: WeaponId, evolve: boolean) => void;
  onSpawnEnemy: (kind: EnemyKind) => void;
  onToggleGodMode: () => void;
  onOpenLevelUp: () => void;
  onOpenChest: () => void;
  onOpenPause: () => void;
  onClearEnemies: () => void;
  onTriggerDeath: () => void;
  onTriggerVictory: () => void;
  onChargeUltimate: () => void;
  onSpawnAltar: () => void;
  onSpawnRitual: () => void;
  onSpawnBossPortal: () => void;
  onTriggerBossIntro: () => void;
  onTriggerBossPhase2: () => void;
  onToggleLowHp: () => void;
}

export class StudioDrawerView {
  private readonly drawerEl: HTMLElement;
  private readonly weaponsLabel: HTMLElement;
  private readonly weaponsGrid: HTMLElement;
  private readonly skinsLabel: HTMLElement;
  private readonly skinsGrid: HTMLElement;
  private readonly btnGod: HTMLButtonElement;
  private readonly callbacks: StudioDrawerCallbacks;

  constructor(root: HTMLElement, callbacks: StudioDrawerCallbacks) {
    this.callbacks = callbacks;
    this.drawerEl = root.querySelector<HTMLElement>('#studio-drawer')!;
    this.weaponsLabel = root.querySelector<HTMLElement>('#studio-weapons-label')!;
    this.weaponsGrid = root.querySelector<HTMLElement>('#studio-weapons-grid')!;
    this.skinsLabel = root.querySelector<HTMLElement>('#studio-skins-label')!;
    this.skinsGrid = root.querySelector<HTMLElement>('#studio-skins-grid')!;
    this.btnGod = root.querySelector<HTMLButtonElement>('#btn-dbg-god')!;

    root.querySelector('#btn-studio-close')!.addEventListener('click', () => this.toggle(false));

    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-dbg-hero]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.dbgHero as CharacterId;
        this.callbacks.onSwitchHero(id);
      });
    });

    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-dbg-enemy]').forEach((b) => {
      b.addEventListener('click', () => {
        this.callbacks.onSpawnEnemy(b.dataset.dbgEnemy as EnemyKind);
      });
    });

    this.btnGod.addEventListener('click', () => this.callbacks.onToggleGodMode());
    root.querySelector('#btn-dbg-roll')!.addEventListener('click', () => this.callbacks.onTriggerRoll());
    root.querySelector('#btn-dbg-attack')!.addEventListener('click', () => this.callbacks.onTriggerAttack());
    root.querySelector('#btn-dbg-lvl')!.addEventListener('click', () => this.callbacks.onOpenLevelUp());
    root.querySelector('#btn-dbg-chest')!.addEventListener('click', () => this.callbacks.onOpenChest());
    root.querySelector('#btn-dbg-pause')!.addEventListener('click', () => this.callbacks.onOpenPause());
    root.querySelector('#btn-dbg-clear')!.addEventListener('click', () => this.callbacks.onClearEnemies());
    root.querySelector('#btn-dbg-death')!.addEventListener('click', () => this.callbacks.onTriggerDeath());
    root.querySelector('#btn-dbg-victory')!.addEventListener('click', () => this.callbacks.onTriggerVictory());
    root.querySelector('#btn-dbg-ult')!.addEventListener('click', () => this.callbacks.onChargeUltimate());
    root.querySelector('#btn-dbg-altar')!.addEventListener('click', () => this.callbacks.onSpawnAltar());
    root.querySelector('#btn-dbg-ritual')!.addEventListener('click', () => this.callbacks.onSpawnRitual());
    root.querySelector('#btn-dbg-portal')!.addEventListener('click', () => this.callbacks.onSpawnBossPortal());
    root.querySelector('#btn-dbg-bossintro')!.addEventListener('click', () => this.callbacks.onTriggerBossIntro());
    root.querySelector('#btn-dbg-bossphase2')!.addEventListener('click', () => this.callbacks.onTriggerBossPhase2());
    root.querySelector('#btn-dbg-lowhp')!.addEventListener('click', () => this.callbacks.onToggleLowHp());
  }

  public isOpen(): boolean {
    return this.drawerEl.dataset.open === 'true';
  }

  public toggle(force?: boolean, snap: HudSnapshot | null = null): void {
    const next = force ?? !this.isOpen();
    this.drawerEl.dataset.open = String(next);
    if (next) this.renderWeapons(snap);
  }

  public syncGodButton(enabled: boolean): void {
    this.btnGod.textContent = t(enabled ? 'studio_god_on' : 'studio_god_off');
    this.btnGod.classList.toggle('studio-chip--active', enabled);
  }

  public renderSkins(): void {
    const charId = this.callbacks.getSelectedChar();
    const char = CHARACTER_MAP[charId];
    const skins = getHeroSkins(charId);
    const activeSkin = getSkinDef(charId, this.callbacks.getSelectedSkin(charId));
    this.skinsLabel.textContent = t('studio_skins_lbl', { name: char.name });
    this.skinsGrid.innerHTML = '';

    for (const s of skins) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `studio-chip ${s.id === activeSkin.id ? 'studio-chip--active' : ''}`;
      btn.dataset.dbgSkin = s.id;
      btn.textContent = s.name.split(' ')[0];
      btn.title = `${s.name} — ${s.subtitle}`;
      btn.addEventListener('click', () => {
        this.callbacks.onSelectSkin(s.id);
        this.renderSkins();
      });
      this.skinsGrid.appendChild(btn);
    }
  }

  public renderWeapons(snap: HudSnapshot | null): void {
    this.renderSkins();
    const char = CHARACTER_MAP[this.callbacks.getSelectedChar()];
    this.weaponsLabel.textContent = t('studio_weapons_lbl', { name: char.name });
    this.weaponsGrid.innerHTML = '';

    for (const wId of char.allowedWeapons) {
      const def = getWeaponText(wId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-chip';
      btn.dataset.dbgWeapon = wId;
      btn.textContent = def.name;
      btn.addEventListener('click', () => this.callbacks.onToggleWeapon(wId, false));
      this.weaponsGrid.appendChild(btn);
    }

    const startDef = WEAPONS[char.startWeapon];
    const startText = getWeaponText(char.startWeapon);
    if (startDef.evolvedName) {
      const evoBtn = document.createElement('button');
      evoBtn.type = 'button';
      evoBtn.className = 'studio-chip';
      evoBtn.dataset.dbgEvo = char.startWeapon;
      evoBtn.textContent = `${startText.evolvedName ?? startDef.evolvedName} ★`;
      evoBtn.addEventListener('click', () => this.callbacks.onToggleWeapon(char.startWeapon, true));
      this.weaponsGrid.appendChild(evoBtn);
    }

    this.syncActiveStates(snap);
  }

  public syncActiveStates(snap: HudSnapshot | null): void {
    const selectedChar = this.callbacks.getSelectedChar();
    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-dbg-hero]').forEach((b) => {
      b.classList.toggle('studio-chip--active', b.dataset.dbgHero === selectedChar);
    });

    const activeNormal = new Set<string>();
    const activeEvo = new Set<string>();
    if (snap) {
      for (const w of snap.weapons) {
        if (w.evolved) activeEvo.add(w.id);
        else activeNormal.add(w.id);
      }
    }

    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-dbg-weapon]').forEach((b) => {
      const id = b.dataset.dbgWeapon ?? '';
      const on = activeNormal.has(id) || activeEvo.has(id);
      b.classList.toggle('studio-chip--active', on);
      b.setAttribute('aria-pressed', String(on));
    });

    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-dbg-evo]').forEach((b) => {
      const id = b.dataset.dbgEvo ?? '';
      const on = activeEvo.has(id);
      b.classList.toggle('studio-chip--active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
}
