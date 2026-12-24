import { CHARACTER_MAP, WEAPONS } from '../../game/catalog';
import type { EnemyKind } from '../../game/core/entities';
import type { CharacterId, HudSnapshot, WeaponId } from '../../game/types';

export interface StudioDrawerCallbacks {
  getSelectedChar: () => CharacterId;
  onSwitchHero: (id: CharacterId) => void;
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
}

export class StudioDrawerView {
  private readonly drawerEl: HTMLElement;
  private readonly weaponsLabel: HTMLElement;
  private readonly weaponsGrid: HTMLElement;
  private readonly btnGod: HTMLButtonElement;
  private readonly callbacks: StudioDrawerCallbacks;

  constructor(root: HTMLElement, callbacks: StudioDrawerCallbacks) {
    this.callbacks = callbacks;
    this.drawerEl = root.querySelector<HTMLElement>('#studio-drawer')!;
    this.weaponsLabel = root.querySelector<HTMLElement>('#studio-weapons-label')!;
    this.weaponsGrid = root.querySelector<HTMLElement>('#studio-weapons-grid')!;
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
    root.querySelector('#btn-dbg-lvl')!.addEventListener('click', () => this.callbacks.onOpenLevelUp());
    root.querySelector('#btn-dbg-chest')!.addEventListener('click', () => this.callbacks.onOpenChest());
    root.querySelector('#btn-dbg-pause')!.addEventListener('click', () => this.callbacks.onOpenPause());
    root.querySelector('#btn-dbg-clear')!.addEventListener('click', () => this.callbacks.onClearEnemies());
    root.querySelector('#btn-dbg-death')!.addEventListener('click', () => this.callbacks.onTriggerDeath());
    root.querySelector('#btn-dbg-victory')!.addEventListener('click', () => this.callbacks.onTriggerVictory());
    root.querySelector('#btn-dbg-ult')!.addEventListener('click', () => this.callbacks.onChargeUltimate());
    root.querySelector('#btn-dbg-altar')!.addEventListener('click', () => this.callbacks.onSpawnAltar());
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
    this.btnGod.textContent = enabled ? 'Invencible: ON' : 'Invencible: OFF';
    this.btnGod.classList.toggle('studio-chip--active', enabled);
  }

  public renderWeapons(snap: HudSnapshot | null): void {
    const char = CHARACTER_MAP[this.callbacks.getSelectedChar()];
    this.weaponsLabel.textContent = `Habilidades de ${char.name}`;
    this.weaponsGrid.innerHTML = '';

    for (const wId of char.allowedWeapons) {
      const def = WEAPONS[wId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-chip';
      btn.dataset.dbgWeapon = wId;
      btn.textContent = def.name;
      btn.addEventListener('click', () => this.callbacks.onToggleWeapon(wId, false));
      this.weaponsGrid.appendChild(btn);
    }

    const startDef = WEAPONS[char.startWeapon];
    if (startDef.evolvedName) {
      const evoBtn = document.createElement('button');
      evoBtn.type = 'button';
      evoBtn.className = 'studio-chip';
      evoBtn.dataset.dbgEvo = char.startWeapon;
      evoBtn.textContent = `${startDef.evolvedName} ★`;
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
