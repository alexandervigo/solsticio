/**
 * Sigilos SVG monocromos gótico-alquímicos (cero emojis).
 * Todos dibujados sobre grilla 24x24 con trazo fino 1.5px.
 */
const SVG_PATHS: Record<string, string> = {
  // Emblema del juego (Eclipse del Solsticio)
  eclipse:
    '<circle cx="12" cy="12" r="7.5"/><path d="M14.5 5.2a6.5 6.5 0 1 0 4.3 9.3 5.2 5.2 0 1 1-4.3-9.3Z" fill="currentColor" opacity="0.22"/><path d="M12 1.5v2.2M12 20.3v2.2M1.5 12h2.2M20.3 12h2.2M4.6 4.6l1.5 1.5M17.9 17.9l1.5 1.5M19.4 4.6l-1.5 1.5M6.1 17.9l-1.5 1.5"/>',

  // Arquetipos
  vaelen:
    '<path d="M12 3v18M7 8l5-5 5 5M8 15h8M9.5 19h5"/>',
  lyra:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5.6 5.6l2.4 2.4M16 16l2.4 2.4M18.4 5.6L16 8M8 16l-2.4 2.4"/>',
  kael:
    '<path d="M12 2l6 10-6 10-6-10 6-10Z"/><circle cx="12" cy="12" r="2.2"/>',

  // Armas y Evoluciones
  scythe:
    '<path d="M17 4c-5.5 0-10 3.5-11 9.5 2.5-2.5 5.8-3.8 9.5-3.8"/><path d="M15.5 4.2L7 20"/>',
  scythe_evo:
    '<circle cx="12" cy="12" r="8"/><path d="M12 4c4.5 2 6.5 6.5 4.5 11-2 4.5-6.5 6.5-11 4.5"/><circle cx="12" cy="12" r="2.5"/>',
  whirlwind:
    '<path d="M12 3a9 9 0 1 1-6.4 2.6"/><path d="M12 7a5 5 0 1 1-3.5 1.5"/><path d="M5.6 5.6L9 6 7 9"/>',
  golden_wave:
    '<path d="M4 18C7 9 13 5 20 4c-3 6-4 11-9 15l-7-1Z"/><path d="M9 14l6-6"/>',
  arcane_beam:
    '<path d="M3 12h15M13 7l6 5-6 5M6 8v8M9 10v4"/>',
  gravity_well:
    '<circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 9 9M21 12a9 9 0 0 1-9 9M12 21a9 9 0 0 1-9-9M3 12a9 9 0 0 1 9-9" stroke-dasharray="5 3"/><path d="M12 5v3M12 16v3M5 12h3M16 12h3"/>',
  alchemical_blast:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
  knives:
    '<path d="M4 20l7-7m0 0l7-9-2 7-5 2Z"/><path d="M10 20l4-4"/>',
  needles:
    '<path d="M12 2l2.5 9.5L12 22l-2.5-10.5L12 2Z"/><path d="M5 7l2 5-2 5M19 7l-2 5 2 5"/>',
  needles_evo:
    '<path d="M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3 2-7Z"/><circle cx="12" cy="12" r="2"/>',
  orbs:
    '<circle cx="12" cy="12" r="6.5" stroke-dasharray="3 3"/><circle cx="12" cy="5.5" r="2" fill="currentColor"/><circle cx="17.6" cy="15.2" r="2" fill="currentColor"/><circle cx="6.4" cy="15.2" r="2" fill="currentColor"/>',
  orbs_evo:
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 3.5v4.5M12 16v4.5M3.5 12H8M16 12h4.5"/>',
  lightning:
    '<path d="M13.5 2L5.5 13h5.5l-1 9 8.5-11.5H13l.5-8.5Z"/>',
  flask:
    '<path d="M9.5 3h5M10.5 3v4.5L5.5 17a2.5 2.5 0 0 0 2.2 3.7h8.6a2.5 2.5 0 0 0 2.2-3.7l-5-9.5V3"/><path d="M7.5 15h9"/>',
  nova:
    '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7" stroke-dasharray="4 2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  ember_spears:
    '<path d="M4 20L19 5M14 5h5v5M7 13l4 4"/>',
  arcane_orbs:
    '<circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="8.5" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  miasma:
    '<path d="M5 16a4 4 0 0 1 1-7.8A5.5 5.5 0 0 1 16.5 7 3.8 3.8 0 0 1 19 14.5"/><circle cx="9" cy="18" r="1.4"/><circle cx="14.5" cy="19" r="1.8"/><circle cx="18" cy="17" r="1.1"/>',
  acid_vials:
    '<path d="M8 3h8M10 3v5l-3.5 8a2 2 0 0 0 1.8 3h7.4a2 2 0 0 0 1.8-3L14 8V3"/><circle cx="12" cy="14" r="1.5" fill="currentColor"/>',
  altar:
    '<path d="M5 20h14M7 20v-6h10v6M9 14l3-9 3 9M12 2v3"/>',

  // Pasivas
  ember_heart:
    '<path d="M12 20.5S4 15.2 4 9.5A4.5 4.5 0 0 1 12 6.8a4.5 4.5 0 0 1 8 2.7c0 5.7-8 11-8 11Z"/><path d="M12 11v4"/>',
  hourglass:
    '<path d="M6.5 3h11M6.5 21h11M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4"/>',
  gravity_tome:
    '<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v18H7.5A2.5 2.5 0 0 0 5 22V4.5Z"/><path d="M5 18.5A2.5 2.5 0 0 1 7.5 16H19"/><circle cx="12.5" cy="9" r="2.2"/>',
  ash_boots:
    '<path d="M4 17l5-5 3 2 6-7"/><path d="M14 7h4v4M4 20h16"/>',
  crimson_chalice:
    '<path d="M6 4h12v4a6 6 0 0 1-12 0V4Z"/><path d="M12 14v6M8 20h8"/>',
  obsidian_lens:
    '<path d="M2.5 12S6.5 6 12 6s9.5 6 9.5 6-4 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/>',

  // Meta y recursos
  vitality:
    '<path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="7.5"/>',
  might:
    '<path d="M12 3l3 6-3 12-3-12 3-6Z"/><path d="M7 10h10"/>',
  swiftness:
    '<path d="M4 12h14M13 6l6 6-6 6M4 7h6M4 17h6"/>',
  greed:
    '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5h5v5h-5z"/>',
  heal:
    '<path d="M9.5 3h5M10.5 3v4.5L6 16.5A2.5 2.5 0 0 0 8.2 20h7.6a2.5 2.5 0 0 0 2.2-3.5l-4.5-9V3"/><path d="M12 12v4M10 14h4"/>',

  // HUD & Controles
  skull:
    '<path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2.5h7V16c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7Z"/><circle cx="9.5" cy="10.5" r="1" fill="currentColor"/><circle cx="14.5" cy="10.5" r="1" fill="currentColor"/>',
  coin:
    '<circle cx="12" cy="12" r="7.5"/><path d="M12 7.5l3 4.5-3 4.5-3-4.5 3-4.5Z"/>',
  sound_on:
    '<path d="M5 9.5v5h4l5 4v-13l-5 4H5Z"/><path d="M17.5 8.5a5 5 0 0 1 0 7M19.8 6a8.5 8.5 0 0 1 0 12"/>',
  sound_off:
    '<path d="M5 9.5v5h4l5 4v-13l-5 4H5Z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  pause:
    '<path d="M8.5 5v14M15.5 5v14"/>',
  feather:
    '<path d="M19 5c-4.5 0-9.5 3-12 8.5L5 19l5.5-2c5.5-2.5 8.5-7.5 8.5-12Z"/><path d="M5 19l9-9"/>',
};

export function renderIcon(name: string, size = 18): string {
  const inner = SVG_PATHS[name] ?? SVG_PATHS.eclipse;
  return `<svg class="sigil" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
