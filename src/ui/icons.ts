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
  tsuki:
    '<path d="M3 10.5L12 5l9 5.5-9 1.8-9-1.8Z" fill="currentColor" fill-opacity="0.24"/><path d="M3 10.5L12 5l9 5.5M5 20.5L18.5 7M13.5 9.5l3 3"/>',
  jayce:
    '<path d="M12 2l3 6.5-3 2-3-2L12 2Z" fill="currentColor" fill-opacity="0.34"/><path d="M12 2v20M7.5 9.2c1.2 1.8 2.8 2.6 4.5 2.6s3.3-.8 4.5-2.6M9 17.5l3-2.5 3 2.5"/>',

  // Armas y Evoluciones (emblemas duotono gótico-alquímicos con volumen y detalle)
  scythe:
    '<path d="M18.5 3.5C11 3.5 5.5 7.2 4.2 13.8c3-2.6 6.8-4 11.2-3.8l3.1-6.5Z" fill="currentColor" fill-opacity="0.28"/><path d="M18.5 3.5C11 3.5 5.5 7.2 4.2 13.8c3-2.6 6.8-4 11.2-3.8"/><path d="M17.2 4L7.2 21M14.2 9.5l3.2 1.8"/>',
  scythe_evo:
    '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.14"/><path d="M12 3.5c5 2.2 7.2 7.2 5 12.2-2.2 5-7.2 7.2-12.2 5 3.8-.5 6.8-3 8.2-6.5 1.2-3 .8-6.8-1-10.7Z" fill="currentColor" fill-opacity="0.34"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2"/>',
  whirlwind:
    '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.12" stroke-dasharray="6 3"/><path d="M12 3a9 9 0 1 1-6.8 3.1M12 6.8a5.2 5.2 0 1 1-3.9 1.8"/><path d="M4.8 4.8L9.6 5.6 7.4 9.8Z" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  golden_wave:
    '<path d="M4 18.5C6.8 8.8 13.2 4.5 20.5 3.5c-2.6 6.8-4.5 12-10 16l-6.5-1Z" fill="currentColor" fill-opacity="0.3"/><path d="M4 18.5C6.8 8.8 13.2 4.5 20.5 3.5c-2.6 6.8-4.5 12-10 16l-6.5-1Z"/><path d="M8.5 15.2l7.8-7.8M11 17.5l5.5-5.5" opacity="0.75"/>',
  arcane_beam:
    '<path d="M2.5 9.5h13l5.5 2.5-5.5 2.5h-13V9.5Z" fill="currentColor" fill-opacity="0.26"/><path d="M2.5 12h18.5M14 7l7 5-7 5"/><path d="M5.5 7.5v9M9 9v6" opacity="0.8"/>',
  gravity_well:
    '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.12" stroke-dasharray="5 3"/><circle cx="12" cy="12" r="4.8" fill="currentColor" fill-opacity="0.22"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2M5.3 5.3l2.2 2.2M16.5 16.5l2.2 2.2"/>',
  alchemical_blast:
    '<circle cx="12" cy="12" r="8.2" fill="currentColor" fill-opacity="0.12"/><path d="M12 3.8Q15 9.2 19.1 7.9Q16.2 12 19.1 16.1Q15 14.8 12 20.2Q9 14.8 4.9 16.1Q7.8 12 4.9 7.9Q9 9.2 12 3.8Z" fill="currentColor" fill-opacity="0.18"/><circle cx="12" cy="12" r="3" fill="currentColor" fill-opacity="0.55"/><circle cx="12" cy="3.8" r="1.4" fill="currentColor"/><circle cx="19.1" cy="7.9" r="1.4" fill="currentColor"/><circle cx="19.1" cy="16.1" r="1.4" fill="currentColor"/><circle cx="12" cy="20.2" r="1.4" fill="currentColor"/><circle cx="4.9" cy="16.1" r="1.4" fill="currentColor"/><circle cx="4.9" cy="7.9" r="1.4" fill="currentColor"/>',
  knives:
    '<path d="M19.5 3.5L13 13l-3.5-3.5 10-6Z" fill="currentColor" fill-opacity="0.32"/><path d="M19.5 3.5L13 13l-3.5-3.5 10-6ZM9.5 9.5l-5 5M7.5 14.5l2 2M15 15l5.5-4.5-3 6.5-2.5-2Z"/>',
  needles:
    '<path d="M12 2l3 9.5L12 22l-3-10.5L12 2Z" fill="currentColor" fill-opacity="0.28"/><path d="M5 7l2.2 5L5 17M19 7l-2.2 5L19 17"/>',
  needles_evo:
    '<path d="M12 1.8l2.5 7.7 7.7 2.5-7.7 2.5-2.5 7.7-2.5-7.7-7.7-2.5 7.7-2.5 2.5-7.7Z" fill="currentColor" fill-opacity="0.3"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  orbs:
    '<circle cx="12" cy="12" r="7.2" stroke-dasharray="3 2.5"/><circle cx="12" cy="4.8" r="2.4" fill="currentColor"/><circle cx="18.2" cy="15.6" r="2.4" fill="currentColor"/><circle cx="5.8" cy="15.6" r="2.4" fill="currentColor"/><circle cx="12" cy="12" r="2.2" fill="currentColor" fill-opacity="0.3"/>',
  orbs_evo:
    '<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.14"/><circle cx="12" cy="12" r="4.4" fill="currentColor" fill-opacity="0.34"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
  lightning:
    '<path d="M14.2 1.8L5 13.2h5.8L9.6 22.2 19 10.6h-5.8l1-8.8Z" fill="currentColor" fill-opacity="0.34"/><path d="M14.2 1.8L5 13.2h5.8L9.6 22.2 19 10.6h-5.8l1-8.8Z"/>',
  flask:
    '<path d="M10.2 7.5L5.2 17a2.6 2.6 0 0 0 2.3 3.8h9a2.6 2.6 0 0 0 2.3-3.8l-5-9.5h-3.6Z" fill="currentColor" fill-opacity="0.24"/><path d="M9 3h6M10.2 3v4.5L5.2 17a2.6 2.6 0 0 0 2.3 3.8h9a2.6 2.6 0 0 0 2.3-3.8l-5-9.5V3"/><path d="M6.8 15h10.4" stroke-width="1.8"/><circle cx="10.5" cy="17.5" r="1" fill="currentColor"/><circle cx="14" cy="17" r="1.2" fill="currentColor"/>',
  nova:
    '<circle cx="12" cy="12" r="8.2" fill="currentColor" fill-opacity="0.12" stroke-dasharray="4 2"/><circle cx="12" cy="12" r="4.2" fill="currentColor" fill-opacity="0.34"/><path d="M12 1.8v3.6M12 18.6v3.6M1.8 12h3.6M18.6 12h3.6M4.8 4.8l2.5 2.5M16.7 16.7l2.5 2.5M19.2 4.8l-2.5 2.5M7.3 16.7l-2.5 2.5"/>',
  ember_spears:
    '<path d="M20.5 3.5l-6.8 2.2 4.6 4.6 2.2-6.8Z" fill="currentColor" fill-opacity="0.45"/><path d="M20.5 3.5l-6.8 2.2 4.6 4.6 2.2-6.8ZM3.5 20.5L16 8M6.5 13.5l4 4M11.5 5.5l-7 7M18.5 12.5l-7 7"/>',
  arcane_orbs:
    '<circle cx="12" cy="12" r="8.8" stroke-dasharray="4 2.5" opacity="0.75"/><circle cx="12" cy="12" r="5" fill="currentColor" fill-opacity="0.3"/><path d="M12 5.2l1.6 5.2L18.8 12l-5.2 1.6L12 18.8l-1.6-5.2L5.2 12l5.2-1.6L12 5.2Z" fill="currentColor"/>',
  miasma:
    '<path d="M5.2 16.5a4.2 4.2 0 0 1 .9-8.3A5.8 5.8 0 0 1 17 7.4a4 4 0 0 1 2 7.6H5.2Z" fill="currentColor" fill-opacity="0.28"/><path d="M5.2 16.5a4.2 4.2 0 0 1 .9-8.3A5.8 5.8 0 0 1 17 7.4a4 4 0 0 1 2 7.6"/><circle cx="8.5" cy="19.5" r="1.5" fill="currentColor"/><circle cx="14.5" cy="20" r="1.8" fill="currentColor"/><circle cx="18.2" cy="18.2" r="1.2" fill="currentColor"/>',
  acid_vials:
    '<path d="M9.8 8.2L6.2 16.2a2.2 2.2 0 0 0 2 3.1h7.6a2.2 2.2 0 0 0 2-3.1l-3.6-8H9.8Z" fill="currentColor" fill-opacity="0.3"/><path d="M8.2 3h7.6M10 3v5.2L6.2 16.2a2.2 2.2 0 0 0 2 3.1h7.6a2.2 2.2 0 0 0 2-3.1l-3.8-8V3"/><circle cx="12" cy="14.5" r="1.8" fill="currentColor"/><path d="M4 9l2-2M20 9l-2-2"/>',
  katana:
    '<path d="M20.5 3.5C15.5 7.2 11 11.5 6.8 17.2l-1.3-1.3C10.2 10.5 14.8 6.2 20.5 3.5Z" fill="currentColor" fill-opacity="0.35"/><path d="M20.5 3.5C15.5 7.2 11 11.5 6.8 17.2M4 20l2.8-2.8M5.8 14.8l3.4 3.4"/>',
  katana_evo:
    '<circle cx="12" cy="12" r="8.8" fill="currentColor" fill-opacity="0.12" stroke-dasharray="5 3"/><path d="M20.5 3.5C15.2 7.5 10.6 12 6.4 17.6M3.8 20.2l2.6-2.6M5.5 15l3.5 3.5"/><path d="M16.5 14.5a5 5 0 0 1-7-7" opacity="0.8"/>',
  shadow_clone:
    '<path d="M7.5 9.5L13 6l5.5 3.5-5.5 1.2-5.5-1.2Z" fill="currentColor" fill-opacity="0.28"/><path d="M10 12.5v7M16 12.5v7M6.5 18l11-9M17.5 18l-11-9" opacity="0.85"/>',
  cold_moon_thrust:
    '<path d="M19.5 4.5L5.5 18.5" stroke-width="1.6"/><path d="M19.5 4.5l-6 1.8 4.2 4.2 1.8-6Z" fill="currentColor" fill-opacity="0.38"/><path d="M9.5 5.2a6.8 6.8 0 0 0 9.3 9.3 5.2 5.2 0 1 1-9.3-9.3Z" fill="currentColor" fill-opacity="0.22"/>',
  soul_lantern:
    '<path d="M9 5.5h6l1.5 3.5v6.5L15 18.5H9l-1.5-3V9L9 5.5Z" fill="currentColor" fill-opacity="0.26"/><path d="M12 2.5v3M9 5.5h6l1.5 3.5v6.5L15 18.5H9l-1.5-3V9L9 5.5ZM12 18.5v3"/><path d="M12 9.5l1.6 2.8-1.6 2.5-1.6-2.5L12 9.5Z" fill="currentColor"/>',
  oni_presence:
    '<path d="M6.5 7.5L5 3.5l3.5 2.5h7L19 3.5l-1.5 4c.8 1.4 1 3 1 4.5 0 4.2-2.8 7.5-6.5 8.5-3.7-1-6.5-4.3-6.5-8.5 0-1.5.2-3.1 1-4.5Z" fill="currentColor" fill-opacity="0.24"/><path d="M6.5 7.5L5 3.5l3.5 2.5h7L19 3.5l-1.5 4c.8 1.4 1 3 1 4.5 0 4.2-2.8 7.5-6.5 8.5-3.7-1-6.5-4.3-6.5-8.5 0-1.5.2-3.1 1-4.5Z"/><path d="M8.5 11.5l2.2 1.2M15.5 11.5l-2.2 1.2M9.2 16h5.6"/>',
  spear:
    '<path d="M20.5 3.5l-6.4 2.8 3.6 3.6 2.8-6.4Z" fill="currentColor" fill-opacity="0.38"/><path d="M20.5 3.5l-6.4 2.8 3.6 3.6 2.8-6.4ZM3.5 20.5L16 8M11.8 6.8c2.4.4 4.8 2.8 5.2 5.2"/>',
  spear_evo:
    '<circle cx="12" cy="12" r="8.8" fill="currentColor" fill-opacity="0.14" stroke-dasharray="4 2.5"/><path d="M20.5 3.5l-6.8 2.6 4.2 4.2 2.6-6.8Z" fill="currentColor" fill-opacity="0.45"/><path d="M3.5 20.5L16.2 7.8M9 4.5l-2.5 5h3L7.5 15"/>',
  ego_aegis:
    '<circle cx="12" cy="12" r="7.4" stroke-dasharray="3.5 2.5"/><path d="M12 2.2l1.8 4.2-1.8 1.2-1.8-1.2L12 2.2ZM21.8 12l-4.2 1.8-1.2-1.8 1.2-1.8 4.2 1.8ZM12 21.8l-1.8-4.2 1.8-1.2 1.8 1.2L12 21.8ZM2.2 12l4.2-1.8 1.2 1.8-1.2 1.8L2.2 12Z" fill="currentColor" fill-opacity="0.36"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  thunder_javelin:
    '<path d="M19.8 4.2l-5.8 2.2 3.6 3.6 2.2-5.8Z" fill="currentColor" fill-opacity="0.4"/><path d="M4.2 19.8L16 8M10 4l-3.5 5h3.2L7 14.5M14.5 12l-2 4.5h2.8l-2 4"/>',
  volt_flurry:
    '<path d="M19.8 4.2l-5.6 2.2 3.4 3.4 2.2-5.6Z" fill="currentColor" fill-opacity="0.4"/><path d="M4.5 19.5L16 8"/><path d="M5 9.5L9.5 7l-1.2 3.2L13 8.2M11 16.2l4.2-2.2-1.2 3.2 4.5-2" stroke-width="1.4"/><circle cx="5" cy="9.5" r="1.2" fill="currentColor"/><circle cx="18.5" cy="15.2" r="1.2" fill="currentColor"/>',
  supremacy_field:
    '<polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="currentColor" fill-opacity="0.18"/><path d="M12 3v18M13.6 6.8L9.8 12h3.4l-2.2 5.2"/>',
  altar:
    '<path d="M5 20.5h14M7 20.5v-6.5h10v6.5" fill="currentColor" fill-opacity="0.22"/><path d="M12 3l3.2 8.5H8.8L12 3Z" fill="currentColor" fill-opacity="0.38"/><path d="M5 20.5h14M7 20.5v-6.5h10v6.5M12 1.8v2.2"/>',

  // Pasivas (trazos geométricos limpios estilo Lucide por stat: Daño, Recarga, Área, Velocidad, Vida, Crítico)
  ember_heart:
    '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" y1="14" x2="9" y2="18"/><line x1="7" y1="17" x2="4" y2="20"/><line x1="3" y1="19" x2="5" y2="21"/>',
  hourglass:
    '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
  gravity_tome:
    '<circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><path d="M10.4 21.9a10 10 0 0 0 9.941-15.416"/><path d="M13.5 2.1a10 10 0 0 0-9.841 15.416"/>',
  ash_boots:
    '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>',
  crimson_chalice:
    '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  obsidian_lens:
    '<circle cx="12" cy="12" r="9"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/><polygon points="12,8.5 15.5,12 12,15.5 8.5,12" fill="currentColor" fill-opacity="0.3"/>',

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
  miniboss:
    '<path d="M5.5 6.5L3.5 3l4.5 2h8l4.5-2-2 3.5V13c0 3.8-2.8 6.8-6.5 8-3.7-1.2-6.5-4.2-6.5-8V6.5Z" fill="currentColor" fill-opacity="0.28"/><path d="M5.5 6.5L3.5 3l4.5 2h8l4.5-2-2 3.5V13c0 3.8-2.8 6.8-6.5 8-3.7-1.2-6.5-4.2-6.5-8V6.5ZM8.5 11.5h7M12 7.5v8"/>',
  portal:
    '<path d="M6.5 20.5V11a5.5 5.5 0 0 1 11 0v9.5" fill="currentColor" fill-opacity="0.24"/><path d="M4.5 20.5h15M6.5 20.5V11a5.5 5.5 0 0 1 11 0v9.5"/><ellipse cx="12" cy="12.5" rx="2.4" ry="4.2" fill="currentColor" fill-opacity="0.45"/><path d="M12 3v2M7 4.8l1 1.5M17 4.8l-1 1.5"/>',
  coin:
    '<circle cx="12" cy="12" r="7.5"/><path d="M12 7.5l3 4.5-3 4.5-3-4.5 3-4.5Z"/>',
  sound_on:
    '<path d="M5 9.5v5h4l5 4v-13l-5 4H5Z"/><path d="M17.5 8.5a5 5 0 0 1 0 7M19.8 6a8.5 8.5 0 0 1 0 12"/>',
  sound_off:
    '<path d="M5 9.5v5h4l5 4v-13l-5 4H5Z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  pause:
    '<path d="M8.5 5v14M15.5 5v14"/>',
  fullscreen:
    '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  fullscreen_exit:
    '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  feather:
    '<path d="M19 5c-4.5 0-9.5 3-12 8.5L5 19l5.5-2c5.5-2.5 8.5-7.5 8.5-12Z"/><path d="M5 19l9-9"/>',
};

export function renderIcon(name: string, size = 18): string {
  const inner = SVG_PATHS[name] ?? SVG_PATHS.eclipse;
  return `<svg class="sigil" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export type HeartFillState = 'full' | 'half' | 'empty';

/** Corazón gótico facetado (Relicario de Sangre) con estados lleno, medio y vacío */
export function renderGothicHeart(state: HeartFillState, idx: number): string {
  const clipId = `gh-clip-${idx}`;
  const gradId = `gh-crimson-${idx}`;
  const path = 'M12 21.4L4.2 13.1 3.1 8.1 6.7 4.2 10.6 5.4 12 7.4 13.4 5.4 17.3 4.2 20.9 8.1 19.8 13.1 12 21.4Z';
  const gradDef =
    state !== 'empty'
      ? `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#D94B4E"/><stop offset="55%" stop-color="#9A2328"/><stop offset="100%" stop-color="#571016"/></linearGradient>`
      : '';
  const defsBlock =
    state === 'half'
      ? `<defs>${gradDef}<clipPath id="${clipId}"><rect x="0" y="0" width="12" height="24"/></clipPath></defs>`
      : gradDef
        ? `<defs>${gradDef}</defs>`
        : '';
  const innerFill =
    state === 'full'
      ? `<path d="${path}" fill="url(#${gradId})" />
         <path d="M6.8 6.4L9.7 7.4 8.2 11.4 5.6 9.1Z" fill="rgba(255,224,208,0.34)" />
         <path d="M12 8.5L15.4 6.2 17.6 8.5 12 18.2Z" fill="rgba(28,6,10,0.28)" />`
      : state === 'half'
        ? `<path d="${path}" fill="rgba(16,14,18,0.86)" />
           <path d="${path}" fill="url(#${gradId})" clip-path="url(#${clipId})" />
           <path d="M6.8 6.4L9.7 7.4 8.2 11.4 5.6 9.1Z" fill="rgba(255,224,208,0.3)" clip-path="url(#${clipId})" />
           <path d="M12 7.2V20.6" stroke="#C89B54" stroke-width="1.1" opacity="0.9"/>`
        : `<path d="${path}" fill="rgba(14,13,17,0.78)" />
           <path d="M9.6 10.2l2.3 2.8-1.4 2.6" stroke="rgba(156,148,136,0.36)" stroke-width="1.1" fill="none"/>`;

  return `<svg class="hud-heart__svg" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
    ${defsBlock}
    ${innerFill}
    <path d="${path}" fill="none" stroke="${state === 'empty' ? 'rgba(130,122,112,0.42)' : '#C89B54'}" stroke-width="1.35" stroke-linejoin="miter"/>
  </svg>`;
}
