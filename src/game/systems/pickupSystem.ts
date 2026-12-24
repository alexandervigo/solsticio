import type { SoundEngine } from '../audio';
import type { WorldState } from '../core/worldState';
import { getPickupRadius } from './stats';

export interface PickupHooks {
  sound: SoundEngine;
  onToast: (message: string) => void;
  onTriggerUpgrade: (reason: 'level' | 'chest') => void;
}

export function updateGemsAndPickups(world: WorldState, dt: number, hooks: PickupHooks): void {
  const p = world.player;
  const pickupR = getPickupRadius(world);

  for (let i = world.gems.length - 1; i >= 0; i--) {
    const g = world.gems[i];
    const dx = p.x - g.x;
    const dy = p.y - g.y;
    const dist = Math.hypot(dx, dy);

    if (dist < pickupR) g.magnetized = true;
    if (g.magnetized && dist > 1) {
      const pullSpeed = 480;
      g.x += (dx / dist) * pullSpeed * dt;
      g.y += (dy / dist) * pullSpeed * dt;
    }

    if (dist < 18) {
      p.xp += g.value;
      world.gems.splice(i, 1);
      hooks.sound.playGem();
      if (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level++;
        p.xpNext = Math.round(8 + p.level * 6 + Math.pow(p.level, 1.38) * 1.4);
        hooks.onTriggerUpgrade('level');
        return;
      }
    }
  }

  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const pk = world.pickups[i];
    pk.bob += dt * 4;
    if (Math.hypot(p.x - pk.x, p.y - pk.y) < 30) {
      world.pickups.splice(i, 1);
      hooks.sound.playPickupSpecial();

      if (pk.kind === 'heal') {
        p.hp = Math.min(p.maxHp, p.hp + pk.value);
        world.floatingTexts.push({
          x: p.x,
          y: p.y - 22,
          text: `+${pk.value} HP`,
          color: '#34D399',
          life: 0.9,
          maxLife: 0.9,
          crit: true,
        });
      } else if (pk.kind === 'magnet') {
        for (const g of world.gems) g.magnetized = true;
        hooks.onToast('IMÁN DE ALMAS ACTIVADO');
      } else if (pk.kind === 'gold') {
        const greedMult = 1 + world.saveSnapshot.metaLevels.greed * 0.2;
        const gain = Math.round(pk.value * greedMult);
        world.runGold += gain;
        world.floatingTexts.push({
          x: p.x,
          y: p.y - 22,
          text: `+${gain} ORO`,
          color: '#FBBF24',
          life: 0.9,
          maxLife: 0.9,
          crit: true,
        });
      } else if (pk.kind === 'chest') {
        p.hp = Math.min(p.maxHp, p.hp + 35);
        hooks.onTriggerUpgrade('chest');
        return;
      }
    }
  }
}
