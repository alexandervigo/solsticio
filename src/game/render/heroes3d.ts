import type { CharacterId, SkinDef } from '../types';
import type { Rig3D, SharedMaterials } from './materials3d';
import { createSkinnedMaterials } from './rigs/heroRigShared';
import { buildJayceRig } from './rigs/jayceRig3d';
import { buildKaelRig } from './rigs/kaelRig3d';
import { buildLyraRig } from './rigs/lyraRig3d';
import { buildTsukiRig } from './rigs/tsukiRig3d';
import { buildVaelenRig } from './rigs/vaelenRig3d';

export { buildVaelenRig };

export function buildHeroRig(id: CharacterId, baseMaterials: SharedMaterials, skin?: SkinDef): Rig3D {
  const { mats, owned } = createSkinnedMaterials(baseMaterials, id, skin);
  const ornament = skin?.ornament ?? 'none';
  if (id === 'vaelen') return buildVaelenRig(mats, owned, ornament);
  if (id === 'lyra') return buildLyraRig(mats, owned, ornament);
  if (id === 'tsuki') return buildTsukiRig(mats, owned, ornament);
  if (id === 'jayce') return buildJayceRig(mats, owned, ornament);
  return buildKaelRig(mats, owned, ornament);
}
