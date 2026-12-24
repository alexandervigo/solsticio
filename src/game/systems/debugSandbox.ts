import type { SoundEngine } from '../audio';
import { CHARACTER_MAP } from '../catalog';
import type { EnemyKind } from '../core/entities';
import type { WorldState } from '../core/worldState';
import type { CharacterId, WeaponId } from '../types';
import { computeMaxHpForCharacter } from './stats';
import { spawnEnemy } from './waveDirector';

export interface DebugSandboxHooks {
  sound: SoundEngine;
  emitHud: () => void;
  onToast: (message: string) => void;
  onOpenLevelUp: () => void;
  onOpenChest: () => void;
  onTriggerDeath: () => void;
  onTriggerVictory: () => void;
}

/**
 * Encapsula todos los comandos del Campo de Pruebas (Studio Sandbox)
 * fuera del motor principal para mantener SRP.
 */
export class DebugSandbox {
  private readonly world: WorldState;
  private readonly hooks: DebugSandboxHooks;

  constructor(world: WorldState, hooks: DebugSandboxHooks) {
    this.world = world;
    this.hooks = hooks;
  }

  public setGodMode(enabled: boolean): void {
    this.world.godMode = enabled;
    if (enabled) this.world.player.hp = this.world.player.maxHp;
    this.hooks.emitHud();
  }

  public isGodMode(): boolean {
    return this.world.godMode;
  }

  public switchCharacter(id: CharacterId): void {
    const char = CHARACTER_MAP[id];
    const p = this.world.player;
    p.characterId = id;
    p.maxHp = computeMaxHpForCharacter(this.world, id);
    p.hp = p.maxHp;

    this.world.weaponLevels.clear();
    this.world.evolvedWeapons.clear();
    this.world.weaponTimers.clear();
    this.world.weaponLevels.set(char.startWeapon, 1);
    this.world.weaponTimers.set(char.startWeapon, 0.1);

    this.hooks.emitHud();
    this.hooks.onToast(`HÉROE ACTIVO: ${char.name.toUpperCase()}`);
  }

  public toggleWeapon(wId: WeaponId, evolve = false): boolean {
    const isActive =
      this.world.weaponLevels.has(wId) &&
      (evolve ? this.world.evolvedWeapons.has(wId) : !this.world.evolvedWeapons.has(wId));
    if (isActive) {
      if (evolve) {
        this.world.evolvedWeapons.delete(wId);
      } else {
        this.world.weaponLevels.delete(wId);
        this.world.evolvedWeapons.delete(wId);
        this.world.weaponTimers.delete(wId);
      }
      this.hooks.emitHud();
      return false;
    }
    this.world.weaponLevels.set(wId, evolve ? 5 : Math.max(1, this.world.weaponLevels.get(wId) ?? 1));
    if (evolve) this.world.evolvedWeapons.add(wId);
    else this.world.evolvedWeapons.delete(wId);
    this.world.weaponTimers.set(wId, 0);
    this.hooks.emitHud();
    return true;
  }

  public spawnEnemyInFront(kind: EnemyKind): void {
    const p = this.world.player;
    const ang = Math.atan2(p.facingY, p.facingX);
    const dist = kind === 'boss' ? 240 : 185;
    spawnEnemy(this.world, kind, Math.max(1, this.world.elapsed / 60), {
      x: p.x + Math.cos(ang) * dist,
      y: p.y + Math.sin(ang) * dist,
    });
    if (kind === 'boss' || kind === 'miniboss') {
      this.hooks.sound.playBossHorn();
    }
    this.hooks.emitHud();
  }

  public clearEnemies(): void {
    this.world.enemies.length = 0;
    this.world.projectiles.length = 0;
    this.hooks.emitHud();
  }

  public openLevelUp(): void {
    this.hooks.onOpenLevelUp();
  }

  public openChest(): void {
    this.hooks.onOpenChest();
  }

  public triggerDeath(): void {
    this.hooks.onTriggerDeath();
  }

  public triggerVictory(): void {
    this.hooks.onTriggerVictory();
  }

  public chargeUltimate(): void {
    this.world.player.ultCharge = 100;
    this.hooks.emitHud();
    this.hooks.onToast('✦ ULTIMATE LISTA — PULSÁ [Q] ✦');
  }

  public spawnAltarInFront(): void {
    const p = this.world.player;
    const ang = Math.atan2(p.facingY, p.facingX);
    this.world.altars = [
      {
        x: p.x + Math.cos(ang) * 190,
        y: p.y + Math.sin(ang) * 190,
        radius: 86,
        progress: 0,
        duration: 4.0,
      },
    ];
    this.hooks.emitHud();
    this.hooks.onToast('✦ ALTAR DE CENIZA DESPERTADO ✦');
  }
}
