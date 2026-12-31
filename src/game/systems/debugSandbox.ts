import type { SoundEngine } from '../audio';
import { CHARACTER_MAP, getSkinDef } from '../catalog';
import type { EnemyKind } from '../core/entities';
import {
  clearCombatVfxAndHazards,
  PLAYER_TIMINGS,
  resetPlayerCombatState,
  type WorldState,
} from '../core/worldState';
import type { CharacterId, WeaponId } from '../types';
import { triggerPlayerDodge } from './playerSystem';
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
    p.skinId = getSkinDef(id, this.world.saveSnapshot?.selectedSkins?.[id]).id;
    p.maxHp = computeMaxHpForCharacter(this.world, id);
    p.hp = p.maxHp;
    resetPlayerCombatState(p);
    clearCombatVfxAndHazards(this.world);

    this.world.weaponLevels.clear();
    this.world.evolvedWeapons.clear();
    this.world.weaponTimers.clear();
    this.world.weaponCooldownMax.clear();
    this.world.weaponLevels.set(char.startWeapon, 1);
    this.world.weaponTimers.set(char.startWeapon, 0.1);

    this.hooks.emitHud();
    this.hooks.onToast(`HÉROE ACTIVO: ${char.name.toUpperCase()}`);
  }

  public setSkin(skinId: string): void {
    const p = this.world.player;
    const skin = getSkinDef(p.characterId, skinId);
    p.skinId = skin.id;
    if (this.world.saveSnapshot?.selectedSkins) {
      this.world.saveSnapshot.selectedSkins[p.characterId] = skin.id;
    }
    this.hooks.onToast(`SKIN: ${skin.name.toUpperCase()}`);
  }

  public triggerTestRoll(): void {
    if (!this.world.running || this.world.paused) return;
    const p = this.world.player;
    p.dodgeCooldown = 0;
    p.dodgeTimer = 0;
    triggerPlayerDodge(this.world, this.hooks.sound, p.facingX, p.facingY);
  }

  public triggerTestAttack(): void {
    if (!this.world.running || this.world.paused) return;
    const p = this.world.player;
    p.attackAnimTimer = PLAYER_TIMINGS.attackAnimDuration;
    const angle = Math.atan2(p.facingY, p.facingX);
    if (p.characterId === 'jayce') {
      p.attackAnimTimer = 0.74;
      p.attackAnimKind = 'normal';
      p.attackComboStep = ((p.attackComboStep + 1) % 3) as 0 | 1 | 2;
      if (p.attackComboStep === 2) {
        this.world.slashes.push({
          x: p.x,
          y: p.y,
          angle,
          radius: 145,
          arc: Math.PI * 0.92,
          life: 0.34,
          maxLife: 0.34,
          evolved: true,
          followPlayer: true,
          style: 'jayce_sweep',
          outerColor: '#2563EB',
          innerColor: '#F0FAFF',
        });
      } else if (p.attackComboStep === 1) {
        this.world.shockwaves.push({
          x: p.x + Math.cos(angle) * 32,
          y: p.y + Math.sin(angle) * 32,
          radius: 14,
          maxRadius: 118,
          life: 0.28,
          maxLife: 0.28,
          color: '#7DD3FC',
          style: 'jayce_pulse',
        });
        this.world.slashes.push({
          x: p.x + Math.cos(angle) * 32,
          y: p.y + Math.sin(angle) * 32,
          angle,
          radius: 118,
          arc: Math.PI * 1.75,
          life: 0.28,
          maxLife: 0.28,
          evolved: true,
          style: 'jayce_spin',
          outerColor: '#2563EB',
          innerColor: '#E8F6FF',
        });
      } else {
        this.world.beams.push({
          x: p.x + Math.cos(angle) * 18,
          y: p.y + Math.sin(angle) * 18,
          angle,
          length: 195,
          width: 26,
          life: 0.24,
          maxLife: 0.24,
          evolved: true,
          style: 'jayce_thrust',
          colorOuter: '#2563EB',
          colorCore: '#F0FAFF',
        });
      }
      this.hooks.sound.playSpearThrust(true, false);
      return;
    }

    if (p.characterId === 'vaelen') {
      this.world.slashes.push({
        x: p.x,
        y: p.y,
        angle,
        radius: 128,
        arc: Math.PI * 0.95,
        life: 0.34,
        maxLife: 0.34,
        evolved: false,
        style: 'vaelen_scythe',
        outerColor: '#F6B84C',
        innerColor: '#FFF4D6',
      });
      this.hooks.sound.playVaelenHeavySlash(false, true);
    } else if (p.characterId === 'tsuki') {
      const isDashing = p.dodgeTimer > 0;
      if (isDashing) {
        p.attackAnimKind = 'dash_horizontal';
        const dashLen = 175;
        this.world.slashes.push({
          x: p.x + Math.cos(angle) * (dashLen * 0.5),
          y: p.y + Math.sin(angle) * (dashLen * 0.5),
          angle,
          radius: dashLen * 0.52,
          arc: Math.PI,
          life: 0.28,
          maxLife: 0.28,
          evolved: true,
          followPlayer: false,
          style: 'tsuki_dash',
          outerColor: '#14151E',
          innerColor: '#F0F6FF',
        });
        this.hooks.sound.playKatanaSlash(true, true);
      } else {
        p.attackAnimKind = 'down';
        const reach = 138;
        this.world.slashes.push({
          x: p.x,
          y: p.y,
          angle,
          radius: reach,
          arc: Math.PI * 0.65,
          life: 0.25,
          maxLife: 0.25,
          evolved: false,
          followPlayer: false,
          style: 'tsuki_down',
          outerColor: '#14151E',
          innerColor: '#E8F0FF',
        });
        this.hooks.sound.playKatanaSlash(false, false);
      }
    } else if (p.characterId === 'kael') {
      const dist = 165;
      this.world.thrownFlasks.push({
        startX: p.x,
        startY: p.y,
        targetX: p.x + Math.cos(angle) * dist,
        targetY: p.y + Math.sin(angle) * dist,
        x: p.x,
        y: p.y,
        height: 1.0,
        progress: 0,
        duration: 0.44,
        radius: 64,
        damage: 18,
        zoneLife: 2.6,
      });
      this.hooks.sound.playSlash(false);
    } else {
      this.world.shockwaves.push({
        x: p.x + Math.cos(angle) * 55,
        y: p.y + Math.sin(angle) * 55,
        radius: 14,
        maxRadius: 96,
        life: 0.32,
        maxLife: 0.32,
        color: getSkinDef(p.characterId, p.skinId).accentColor,
      });
      this.hooks.sound.playNeedle(false);
    }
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
        this.world.weaponCooldownMax.delete(wId);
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

  public spawnRitualPillarsInFront(onSpawn: () => void): void {
    this.world.director.ritualSpawned = false;
    this.world.director.bossSpawned = false;
    this.world.bossArena = null;
    this.world.bossIntro = null;
    onSpawn();
    this.hooks.emitHud();
  }
}
