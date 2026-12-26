import type { SoundEngine } from '../audio';
import { CHARACTER_MAP, PASSIVES, WEAPONS } from '../catalog';
import type { WorldState } from '../core/worldState';
import type { PassiveId, UpgradeChoice, WeaponId } from '../types';

export function rollUpgradeChoices(world: WorldState): UpgradeChoice[] {
  const pool: UpgradeChoice[] = [];

  // 1. Evoluciones elegibles primero (carta destacada)
  for (const [wId, lvl] of world.weaponLevels.entries()) {
    const def = WEAPONS[wId];
    if (
      lvl >= def.maxLevel &&
      def.evolvesWith &&
      !world.evolvedWeapons.has(wId) &&
      (world.passiveLevels.get(def.evolvesWith) ?? 0) >= 1
    ) {
      pool.push({
        kind: 'evolution',
        id: wId,
        title: def.evolvedName ?? def.name,
        description: def.evolvedDescription ?? def.description,
        icon: def.evolvedIcon ?? def.icon,
        badge: 'EVOLUCIÓN',
        featured: true,
      });
    }
  }

  // 2. Armas coherentes con el arquetipo elegido
  const maxWeaponSlots = 5;
  const allowed = CHARACTER_MAP[world.player.characterId].allowedWeapons;
  for (const def of Object.values(WEAPONS)) {
    if (!allowed.includes(def.id)) continue;
    const cur = world.weaponLevels.get(def.id) ?? 0;
    if (cur >= def.maxLevel) continue;
    if (cur === 0 && world.weaponLevels.size >= maxWeaponSlots) continue;
    const synPassive = def.evolvesWith ? PASSIVES[def.evolvesWith] : null;
    const synActive = def.evolvesWith ? (world.passiveLevels.get(def.evolvesWith) ?? 0) >= 1 : false;
    pool.push({
      kind: 'weapon',
      id: def.id,
      title: def.name,
      description: def.description,
      icon: def.icon,
      badge: cur === 0 ? 'NUEVA ARMA' : cur + 1 >= def.maxLevel ? `NV ${cur + 1} (MÁX)` : `NIVEL ${cur + 1}`,
      featured: cur === 0,
      currentLevel: cur,
      nextLevel: cur + 1,
      maxLevel: def.maxLevel,
      synergyText: synPassive ? `Sinergia: ${synPassive.name}` : undefined,
      synergyActive: synActive,
    });
  }

  // 3. Reliquias pasivas
  const maxPassiveSlots = 5;
  for (const def of Object.values(PASSIVES)) {
    const cur = world.passiveLevels.get(def.id) ?? 0;
    if (cur >= def.maxLevel) continue;
    if (cur === 0 && world.passiveLevels.size >= maxPassiveSlots) continue;
    const matchingWeapon = allowed
      .map((id) => WEAPONS[id])
      .find((w) => w.evolvesWith === def.id);
    const synActive = matchingWeapon ? (world.weaponLevels.get(matchingWeapon.id) ?? 0) >= 1 : false;
    pool.push({
      kind: 'passive',
      id: def.id,
      title: def.name,
      description: def.description,
      icon: def.icon,
      badge: cur === 0 ? 'RELIQUIA' : cur + 1 >= def.maxLevel ? `NV ${cur + 1} (MÁX)` : `NIVEL ${cur + 1}`,
      featured: false,
      currentLevel: cur,
      nextLevel: cur + 1,
      maxLevel: def.maxLevel,
      synergyText: matchingWeapon ? `Evoluciona: ${matchingWeapon.name}` : undefined,
      synergyActive: synActive,
    });
  }

  // Priorizar evoluciones y mezclar el resto
  const evolutions = pool.filter((c) => c.kind === 'evolution');
  const rest = pool.filter((c) => c.kind !== 'evolution').sort(() => Math.random() - 0.5);
  const picked = [...evolutions, ...rest].slice(0, 3);

  let hasFeatured = false;
  for (const c of picked) {
    if (c.kind === 'evolution') {
      c.featured = true;
      hasFeatured = true;
    } else {
      c.featured = false;
    }
  }
  if (!hasFeatured && picked.length > 0) {
    picked[0].featured = true;
  }

  while (picked.length < 3) {
    picked.push({
      kind: 'heal',
      id: `heal_${picked.length}`,
      title: 'Elixir de Ceniza',
      description: 'Restaura 40% de tu vitalidad máxima y concede +25 de oro.',
      icon: 'heal',
      badge: 'OFRENDA',
      featured: picked.length === 0,
    });
  }

  return picked;
}

export function applyUpgradeChoice(
  world: WorldState,
  choice: UpgradeChoice,
  hooks: { sound: SoundEngine; onToast: (msg: string) => void }
): void {
  if (choice.kind === 'evolution') {
    const wId = choice.id as WeaponId;
    world.evolvedWeapons.add(wId);
    hooks.sound.playPickupSpecial();
    const def = WEAPONS[wId];
    hooks.onToast(`EVOLUCIÓN: ${def?.evolvedName ?? def?.name ?? choice.title}`);
  } else if (choice.kind === 'weapon') {
    const wId = choice.id as WeaponId;
    const prev = world.weaponLevels.get(wId) ?? 0;
    const next = prev + 1;
    world.weaponLevels.set(wId, next);
    if (prev === 0) world.weaponTimers.set(wId, 0.2);
    const def = WEAPONS[wId];
    if (def && next >= def.maxLevel) {
      hooks.onToast(`★ ${def.name.toUpperCase()} AL NIVEL MÁXIMO ★`);
    }
  } else if (choice.kind === 'passive') {
    const pId = choice.id as PassiveId;
    const prev = world.passiveLevels.get(pId) ?? 0;
    const next = prev + 1;
    world.passiveLevels.set(pId, next);
    if (pId === 'crimson_chalice') {
      world.player.maxHp += 25;
      world.player.hp = Math.min(world.player.maxHp, world.player.hp + 25);
    }
    const def = PASSIVES[pId];
    if (def && next >= def.maxLevel) {
      hooks.onToast(`★ ${def.name.toUpperCase()} AL NIVEL MÁXIMO ★`);
    }
  } else if (choice.kind === 'heal') {
    world.player.hp = Math.min(world.player.maxHp, world.player.hp + Math.round(world.player.maxHp * 0.4));
    world.runGold += 25;
  }
}
