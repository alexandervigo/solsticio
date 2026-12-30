import * as THREE from 'three';
import type { CharacterId, SkinDef } from '../../types';
import { makePivot, type SharedMaterials } from '../materials3d';

export function createSkinnedMaterials(
  base: SharedMaterials,
  id: CharacterId,
  skin?: SkinDef
): { mats: SharedMaterials; owned: THREE.Material[] } {
  if (!skin) return { mats: base, owned: [] };
  const owned: THREE.Material[] = [];
  const mats: SharedMaterials = { ...base };
  const s = skin.materials;

  const cloneStd = (src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    const c = src.clone();
    owned.push(c);
    return c;
  };

  if (id === 'vaelen') {
    if (s.primaryColor !== undefined) {
      mats.steelDark = cloneStd(base.steelDark);
      mats.steelDark.color.setHex(s.primaryColor);
      if (s.roughnessShift) {
        mats.steelDark.roughness = THREE.MathUtils.clamp(
          mats.steelDark.roughness + s.roughnessShift,
          0.16,
          0.72
        );
      }
      if (s.metalnessShift) {
        mats.steelDark.metalness = THREE.MathUtils.clamp(
          mats.steelDark.metalness + s.metalnessShift,
          0.25,
          0.78
        );
      }
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
      if (s.glowEmissive !== undefined) {
        mats.steelBright.emissive.setHex(s.glowEmissive);
        mats.steelBright.emissiveIntensity = 0.22;
      }
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.clothColor !== undefined) {
      mats.ochreCloth = cloneStd(base.ochreCloth);
      mats.ochreCloth.color.setHex(s.clothColor);
    }
    if (s.glowColor !== undefined) {
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.glowColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.goldGlow.emissiveIntensity = 1.35;
    }
  } else if (id === 'lyra') {
    if (s.primaryColor !== undefined) {
      mats.obsidian = cloneStd(base.obsidian);
      mats.obsidian.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.jadeCloth = cloneStd(base.jadeCloth);
      mats.jadeCloth.color.setHex(s.clothColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.hairColor !== undefined) {
      mats.silverHair = cloneStd(base.silverHair);
      mats.silverHair.color.setHex(s.hairColor);
    }
    if (s.glowColor !== undefined) {
      mats.jadeGlow = cloneStd(base.jadeGlow);
      mats.jadeGlow.color.setHex(s.glowColor);
      mats.jadeGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.jadeGlow.emissiveIntensity = 1.45;
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.glowColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.goldGlow.emissiveIntensity = 1.15;
    }
  } else if (id === 'kael') {
    if (s.primaryColor !== undefined) {
      mats.burgundy = cloneStd(base.burgundy);
      mats.burgundy.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.crimsonCloth = cloneStd(base.crimsonCloth);
      mats.crimsonCloth.color.setHex(s.clothColor);
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.trimColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.trimColor);
      mats.goldGlow.emissiveIntensity = 0.85;
    }
    if (s.glowColor !== undefined) {
      mats.crimsonGlow = cloneStd(base.crimsonGlow);
      mats.crimsonGlow.color.setHex(s.glowColor);
      mats.crimsonGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.crimsonGlow.emissiveIntensity = 1.45;
    }
  } else if (id === 'tsuki') {
    if (s.primaryColor !== undefined) {
      mats.obsidian = cloneStd(base.obsidian);
      mats.obsidian.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.crimsonCloth = cloneStd(base.crimsonCloth);
      mats.crimsonCloth.color.setHex(s.clothColor);
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.glowColor !== undefined) {
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.glowColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.goldGlow.emissiveIntensity = 1.55;
    }
  } else if (id === 'jayce') {
    if (s.primaryColor !== undefined) {
      mats.steelDark = cloneStd(base.steelDark);
      mats.steelDark.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.obsidian = cloneStd(base.obsidian);
      mats.obsidian.color.setHex(s.clothColor);
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.hairColor !== undefined) {
      mats.silverHair = cloneStd(base.silverHair);
      mats.silverHair.color.setHex(s.hairColor);
    }
    if (s.glowColor !== undefined) {
      mats.jadeGlow = cloneStd(base.jadeGlow);
      mats.jadeGlow.color.setHex(s.glowColor);
      mats.jadeGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.jadeGlow.emissiveIntensity = 1.55;
    }
  }

  return { mats, owned };
}

export function createHeroRoot(comY = 0.92): { root: THREE.Group; rollPivot: THREE.Group; body: THREE.Group } {
  const root = new THREE.Group();
  const rollPivot = makePivot(0, comY, 0);
  const body = makePivot(0, -comY, 0);
  rollPivot.add(body);
  root.add(rollPivot);
  return { root, rollPivot, body };
}
