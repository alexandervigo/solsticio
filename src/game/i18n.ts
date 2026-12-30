import { CHARACTER_MAP, META_UPGRADES, PASSIVES, ULTIMATE_NAMES, WEAPONS } from './catalog';
import type {
  CharacterId,
  GraphicsPresetId,
  GraphicsQuality,
  Language,
  MetaUpgradeId,
  PassiveId,
  WeaponId,
} from './types';

let currentLang: Language = 'es';

export function getLang(): Language {
  return currentLang;
}

export function setLang(lang: Language): void {
  currentLang = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

export function isEn(): boolean {
  return currentLang === 'en';
}

const UI_STRINGS = {
  es: {
    // Title screen
    title_edition: 'Catedral de Ceniza · Acto I',
    title_enter: '✦ Pulsa cualquier tecla o haz clic para entrar ✦',
    fullscreen: 'Pantalla completa',
    fullscreen_exit: 'Salir',
    fullscreen_exit_label: 'Salir de pantalla completa',
    sound_on: 'Sonido',
    sound_off: 'Silencio',

    // Hub topbar & pins
    nav_table: 'Mesa',
    nav_expedition: 'Arquetipos',
    nav_sanctuary: 'Santuario',
    nav_settings: 'Ajustes',
    btn_studio: 'Pruebas',
    btn_studio_title: 'Abrir Campo de Pruebas',
    gold_title: 'Oro acumulado',
    pin_expedition_title: 'Arquetipos',
    pin_expedition_sub_empty: 'Elegir portador',
    pin_expedition_sub_selected: '{name} · Cambiar',
    pin_sanctuary_title: 'Santuario',
    pin_sanctuary_sub: '{ranks}/{max} rangos',
    pin_settings_title: 'Ajustes',
    pin_settings_muted: 'Audio silenciado',

    // Hub footer
    footer_stats: 'Estadísticas',
    footer_controls: 'Controles',
    stat_time: 'Tiempo',
    stat_kills: 'Bajas',
    stat_victories: 'Victorias',
    stat_gold: 'Oro',
    stat_level: 'Nivel',
    stat_gold_earned: 'Oro ganado',
    ctrl_move: 'Mover',
    ctrl_aim: 'Apuntar',
    ctrl_dodge: 'Esquive',
    ctrl_space: 'ESPACIO',
    ctrl_ult: 'Ultimate',
    ctrl_pause: 'Pausa',
    btn_play: '✦ Comenzar Expedición ✦',
    disclaimer_warning: '⚠ Primero debés elegir un personaje',
    disclaimer_ready: 'Arquetipo activo: <strong>{name}</strong> · {title}',

    // Archetypes & Sanctuary
    archetype_chosen: 'Elegido',
    sanctuary_title: 'Santuario de Bendiciones',
    sanctuary_preview_empty: 'Bendiciones permanentes para todos los arquetipos',
    sanctuary_gold_pill: '{gold} Oro',
    meta_max: 'MÁX',
    sanctuary_preview_hero: '{name}: HP {hp} · Daño {dmg} · Vel {spd} · Oro +{gold}%',

    // Settings — Códice de Calibración
    settings_title: 'Códice de Calibración',
    settings_custom_badge: 'Personalizado',
    settings_reset: 'Restaurar',
    settings_audio: 'Audio',
    settings_audio_active: 'Audio activo · Silenciar',
    settings_audio_muted: 'Audio silenciado · Activar',
    settings_music: 'Música',
    settings_sfx: 'Efectos (SFX)',
    settings_language: 'Idioma',
    settings_profile: 'Perfil Gráfico',
    settings_graphics: 'Gráficos',
    gfx_low: 'Bajos',
    gfx_medium: 'Medios',
    gfx_high: 'Altos',
    gfx_tier0_notice:
      'Modo ligero sin aceleración GPU detectado: los controles 3D se mantienen desactivados para preservar fluidez.',
    settings_visual_prefs: 'Preferencias Visuales',
    settings_live: 'En vivo',
    impact_high: 'Alto',
    impact_med: 'Medio',
    impact_low: 'Bajo',
    gfx_shadows_name: 'Sombras suaves',
    gfx_shadows_desc: 'Sombras direccionales en héroes, enemigos y catedral.',
    gfx_bloom_name: 'Resplandor emisivo',
    gfx_bloom_desc: 'Halo Bloom HDR en rayos, velas y habilidades.',
    gfx_grade_name: 'Etalonaje fílmico',
    gfx_grade_desc: 'Contraste gótico y viñeteado sutil (ACES activo).',
    gfx_fog_name: 'Niebla atmosférica',
    gfx_fog_desc: 'Bruma en movimiento y brasas flotantes.',
    gfx_mesh_name: 'Modelos HD y nitidez',
    gfx_mesh_desc: 'Mallas esculpidas y mayor nitidez de pantalla.',
    gfx_blur_name: 'Desenfoque en esquive',
    gfx_blur_desc: 'Estela direccional sutil en esquives.',
    gfx_blur_locked:
      'Bloqueado automáticamente por tu preferencia del sistema de reducir movimiento.',
    quick_shadows: 'Sombras',
    quick_bloom: 'Bloom',
    quick_grade: 'Etalonaje',

    // HUD
    hud_lvl: 'NV {lvl}',
    hud_ult_pct: 'PERIHELIO {pct}%',
    hud_ult_ready: '✦ PERIHELIO [Q] · LISTA ✦',
    hud_ult_title_ready: 'Perihelio al 100% — Pulsa [Q] para activar {name}',
    hud_ult_title_charging: 'Perihelio ({pct}%) — Se carga al abatir enemigos',
    hud_upgrade_one: 'Mejora lista (1)',
    hud_upgrade_many: 'Mejoras listas ({count})',
    hud_dodge_touch: 'ESQ',
    hud_tag_boss: 'JEFE',
    hud_tag_miniboss: 'MINI-JEFE',
    hud_tag_altar: 'ALTAR',
    hud_tag_portal: 'PORTAL',
    hud_tag_pillar: 'PILAR',
    hud_slot_evolved: 'EVOLUCIONADA · NIVEL MÁXIMO',
    hud_slot_weapon_max: 'ARMA · NV {lvl}/{max} (MÁXIMO)',
    hud_slot_weapon: 'ARMA · NV {lvl}/{max}',
    hud_slot_passive_max: 'RELIQUIA · NV {lvl}/{max} (MÁXIMO)',
    hud_slot_passive: 'RELIQUIA · NV {lvl}/{max}',
    hud_slot_max_badge: 'MÁX',
    ult_eyebrow: '✦ CENIT DEL PERIHELIO ✦',
    boss_skip: 'Omitir <kbd>ESPACIO</kbd>',
    boss_name: 'ARCONTE DEL SOLSTICIO',
    boss_title: 'Soberano del Último Eclipse',

    // Level Up
    levelup_callout: '✦ SUBE DE NIVEL ✦',
    levelup_title: 'Subida de Nivel',
    levelup_title_chest: 'Botín del Campeón',
    levelup_badge: '✦ Elige una mejora ✦',
    levelup_badge_chest: '✦ Cofre de Reliquia · +35 Vitalidad ✦',
    levelup_hide: '✦ Ocultar y seguir combatiendo <kbd>TAB</kbd>',
    levelup_hints: 'Clic o teclas [1] [2] [3] para confirmar · [TAB] para ocultar',
    card_evolution: '★ EVOLUCIÓN ★',
    card_weapon_tag: 'ARMA',
    card_buff_tag: 'BUFF',
    card_lvl_new: '{tag} · NV 1/{max}',
    card_lvl_up: '{tag} · NV {cur} → {next}/{max}',
    card_lvl_max: '{tag} · NV {cur} → {next}/{max} ★',
    choice_heal_title: 'Elixir de Ceniza',
    choice_heal_desc: 'Restaura 40% de tu vitalidad máxima y concede +25 de oro.',
    choice_heal_badge: 'OFRENDA',

    // Tutorial
    tut_eyebrow: '✦ Primera Vigilia · {name} ✦',
    tut_title: 'Guía de Expedición',
    tut_lead:
      'Sobreviví a las oleadas del Eclipse, recolectá almas para forjar tu arsenal y encendé los pilares rituales.',
    tut_move_title: 'Movimiento y Apuntado',
    tut_move_desc:
      'Desplazate con WASD y apuntá con el mouse. En móvil: arrastrá a la <strong>izquierda</strong> para moverte y a la <strong>derecha</strong> para apuntar.',
    tut_dodge_keys: '<kbd>ESPACIO</kbd> <span>o ESQ</span>',
    tut_dodge_title: 'Esquive',
    tut_dodge_desc:
      'Rueda con invulnerabilidad breve para cruzar proyectiles y salir de encierros.',
    tut_ult_keys: '<kbd>Q</kbd> <span>o ULT al 100%</span>',
    tut_ult_title: 'Perihelio (Ultimate)',
    tut_ult_desc:
      'Abatí enemigos para cargar la barra y desatá el poder definitivo de tu arquetipo.',
    tut_lvl_title: 'Subidas de Nivel',
    tut_lvl_desc:
      'Elegí una mejora o pulsá <strong>Ocultar</strong> para seguir moviéndote y reabrirla luego sin perder niveles.',
    tut_cta: '✦ Comenzar Vigilia ✦',

    // Pause
    pause_eyebrow: '✦ Vigilia Detenida ✦',
    pause_title: 'Pausa',
    pause_tab_options: 'Opciones',
    pause_tab_arsenal: 'Arsenal',
    pause_resume: '✦ Continuar ✦',
    pause_studio: '✦ Campo de Pruebas',
    pause_quit: 'Volver al Santuario',
    pause_summary_hero: 'Héroe',
    pause_summary_lvl: 'NV',
    pause_arsenal_evolved: 'EVOLUCIONADA',
    pause_arsenal_weapon_max: 'ARMA · NV {lvl}/{max} (MÁX)',
    pause_arsenal_weapon: 'ARMA · NV {lvl}/{max}',
    pause_arsenal_passive_max: 'RELIQUIA · NV {lvl}/{max} (MÁX)',
    pause_arsenal_passive: 'RELIQUIA · NV {lvl}/{max}',
    pause_arsenal_ult: 'PERIHELIO · {pct}%',

    // Game Over
    over_eyebrow_win: '✦ Eclipse Vencido · {name} ✦',
    over_eyebrow_loss: '✦ Vigilia Extinta · {name} ✦',
    over_title_win: 'Solsticio Extinguido',
    over_title_loss: 'Ceniza Dispersa',
    over_sub_record: 'Nuevo récord con {name}. El oro reposa ahora en el Santuario.',
    over_sub_normal: '{name} ha concluido su vigilia. El oro recolectado aguarda en el Santuario.',
    over_damage_title: '✦ Registro de Daño por Arma ✦',
    over_btn_menu: 'Volver al Santuario',
    over_btn_endless: 'Seguir en Modo Infinito',
    over_btn_retry_win: '✦ Nueva Vigilia ✦',
    over_btn_retry_loss: '✦ Intentar de Nuevo ✦',

    // Loading screen
    load_eyebrow: '✦ Tratado del Eclipse · Folio IV ✦',
    load_title: 'El Perihelio',
    load_para1:
      '<span class="codex-dropcap" aria-hidden="true">P</span>erihelio llaman los escribas al punto de la órbita donde un astro roza al Sol y arde con máxima furia. Cuando el Eclipse detuvo el cielo, solo los <strong>Portadores de Ceniza</strong> lograron templar su sangre para canalizar ese instante.',
    load_para2:
      'Al abatir a las legiones del Solsticio, estos héroes acercan su espíritu a la corona solar hasta quebrar el límite mortal y desatar su arte definitivo.',
    load_status_init: 'Consagrando la Catedral...',
    load_status_ready_touch: '✦ Tocar la pantalla para continuar ✦',
    load_status_ready_pc: '✦ Hacer clic o pulsar una tecla para continuar ✦',
    load_svg_aphelion: 'AFELIO',
    load_svg_solstice: 'SOLSTICIO',
    load_svg_perihelion: 'PERIHELIO',
    load_svg_sub: 'mínima distancia · máximo ardor',
    load_svg_fig: 'FIG. IV · CÓDICE DE LOS PORTADORES',

    // Studio Drawer
    studio_title: '✦ Campo de Pruebas',
    studio_hero_lbl: 'Cambiar Héroe en vivo',
    studio_skins_lbl: 'Skins de {name}',
    studio_anims_lbl: 'Probar Animaciones',
    studio_roll: 'Probar Roll',
    studio_attack: 'Probar Ataque',
    studio_weapons_lbl: 'Habilidades de {name}',
    studio_enemies_lbl: 'Invocar Enemigos y Jefes',
    studio_tools_lbl: 'Herramientas',
    studio_god_on: 'Invencible: ON',
    studio_god_off: 'Invencible: OFF',
    studio_clear: 'Limpiar Arena',
    studio_ult: 'Cargar Ultimate [Q]',
    studio_altar: 'Invocar Altar',
    studio_lowhp: 'Vida Crítica (Viñeteado)',
    studio_boss_lbl: 'Eventos de Jefe y Rituales',
    studio_ritual: '3 Pilares (V·M·R)',
    studio_portal: 'Portal en Llamas',
    studio_bossintro: 'Intro + Zona Jefe',
    studio_bossphase2: 'Jefe Fase II',
    studio_screens_lbl: 'Ver Pantallas y Eventos',
    studio_lvl: 'Subir Nivel',
    studio_chest: 'Cofre / Botín',
    studio_pause: 'Ver Pausa',
    studio_death: 'Ver Muerte',
    studio_victory: '✦ Ver Victoria (Solsticio)',

    // Toasts
    toast_studio: 'CAMPO DE PRUEBAS · MODO INVENCIBLE',
    toast_fs_already: 'Ya estás jugando en modo pantalla completa',
    toast_fs_ios: 'En iOS/Safari: tocá Compartir → «Agregar a inicio» para pantalla completa',
    toast_fs_denied: 'Pantalla completa no permitida por este navegador',
    toast_fs_blocked_mobile: 'Tu navegador bloqueó pantalla completa · Probá «Agregar a inicio»',
    toast_fs_blocked: 'Tu navegador bloqueó el modo pantalla completa',
    toast_fs_err_mobile: 'Tocá Compartir → «Agregar a inicio» para jugar sin barra del navegador',
    toast_fs_err: 'No se pudo activar pantalla completa en este navegador',
    toast_ritual: '✦ ENCIENDE LOS 3 PILARES (VERDE · MORADO · ROJO) PARA ABRIR EL PORTAL ✦',
    toast_portal: '✦ PORTAL EN LLAMAS ABIERTO — CRUZA PARA ENFRENTAR AL JEFE ✦',
    toast_evo: 'EVOLUCIÓN: {name}',
    toast_max: '★ {name} AL NIVEL MÁXIMO ★',
    toast_endless: 'MODO INFINITO ACTIVADO',
    toast_webgl_unavailable: 'WebGL no está disponible en este navegador.',
    toast_upgrade_saved: 'MEJORA GUARDADA · PULSA [TAB] O EL BOTÓN SUPERIOR PARA ABRIRLA',
    toast_level_queued: '✦ SUBIDA DE NIVEL ACUMULADA ({total}) · [TAB] PARA ABRIR ✦',
    toast_magnet: 'IMÁN DE ALMAS ACTIVADO',
    floating_gold: '+{gain} ORO',
    wave_2: 'OLEADA II — LOS ACÓLITOS DESPIERTAN',
    wave_3: 'OLEADA III — MONJES ESQUELETO Y GÓLEMS',
    wave_4: 'OLEADA IV — LEGIÓN DE CENIZA',
    wave_5: 'EL ECLIPSE SE CIERRA...',
    toast_miniboss: '¡ARCHIMAGO OSARIO APARECE!',
    toast_boss_spawn: 'JEFE FINAL: ARCONTE DEL SOLSTICIO',
    toast_altar_spawn: '✦ UN ALTAR DE CENIZA HA DESPERTADO ✦',
    skip_to_game: 'Saltar al juego',
    studio_enemy_wisp: 'Sombra',
    studio_enemy_acolyte: 'Acólito',
    studio_enemy_golem: 'Gólem',
    studio_enemy_cultist: 'Cultista',
    studio_enemy_miniboss: 'Campeón',
    studio_enemy_boss: 'Arconte Jefe',
  },
  en: {
    // Title screen
    title_edition: 'Cathedral of Ash · Act I',
    title_enter: '✦ Press any key or click to enter ✦',
    fullscreen: 'Fullscreen',
    fullscreen_exit: 'Exit',
    fullscreen_exit_label: 'Exit fullscreen',
    sound_on: 'Sound',
    sound_off: 'Muted',

    // Hub topbar & pins
    nav_table: 'Table',
    nav_expedition: 'Archetypes',
    nav_sanctuary: 'Sanctuary',
    nav_settings: 'Options',
    btn_studio: 'Sandbox',
    btn_studio_title: 'Open Sandbox',
    gold_title: 'Accumulated Gold',
    pin_expedition_title: 'Archetypes',
    pin_expedition_sub_empty: 'Choose a bearer',
    pin_expedition_sub_selected: '{name} · Change',
    pin_sanctuary_title: 'Sanctuary',
    pin_sanctuary_sub: '{ranks}/{max} ranks',
    pin_settings_title: 'Options',
    pin_settings_muted: 'Audio muted',

    // Hub footer
    footer_stats: 'Statistics',
    footer_controls: 'Controls',
    stat_time: 'Time',
    stat_kills: 'Kills',
    stat_victories: 'Victories',
    stat_gold: 'Gold',
    stat_level: 'Level',
    stat_gold_earned: 'Gold Earned',
    ctrl_move: 'Move',
    ctrl_aim: 'Aim',
    ctrl_dodge: 'Dodge',
    ctrl_space: 'SPACE',
    ctrl_ult: 'Ultimate',
    ctrl_pause: 'Pause',
    btn_play: '✦ Begin Expedition ✦',
    disclaimer_warning: '⚠ You must choose a character first',
    disclaimer_ready: 'Active Archetype: <strong>{name}</strong> · {title}',

    // Archetypes & Sanctuary
    archetype_chosen: 'Chosen',
    sanctuary_title: 'Sanctuary of Blessings',
    sanctuary_preview_empty: 'Permanent blessings for all archetypes',
    sanctuary_gold_pill: '{gold} Gold',
    meta_max: 'MAX',
    sanctuary_preview_hero: '{name}: HP {hp} · Dmg {dmg} · Spd {spd} · Gold +{gold}%',

    // Settings — Códice de Calibración
    settings_title: 'Calibration Codex',
    settings_custom_badge: 'Custom',
    settings_reset: 'Reset',
    settings_audio: 'Audio',
    settings_audio_active: 'Audio on · Mute',
    settings_audio_muted: 'Audio muted · Unmute',
    settings_music: 'Music',
    settings_sfx: 'Effects (SFX)',
    settings_language: 'Language',
    settings_profile: 'Graphics Profile',
    settings_graphics: 'Graphics',
    gfx_low: 'Low',
    gfx_medium: 'Medium',
    gfx_high: 'High',
    gfx_tier0_notice:
      'Lightweight mode without GPU acceleration detected: 3D controls stay disabled to preserve smoothness.',
    settings_visual_prefs: 'Visual Preferences',
    settings_live: 'Live',
    impact_high: 'High',
    impact_med: 'Med',
    impact_low: 'Low',
    gfx_shadows_name: 'Soft Shadows',
    gfx_shadows_desc: 'Directional shadows on heroes, enemies, and the cathedral.',
    gfx_bloom_name: 'Emissive Glow',
    gfx_bloom_desc: 'HDR Bloom halo on lightning, candles, and abilities.',
    gfx_grade_name: 'Filmic Grading',
    gfx_grade_desc: 'Gothic contrast and subtle vignette (ACES active).',
    gfx_fog_name: 'Atmospheric Fog',
    gfx_fog_desc: 'Drifting mist and floating embers.',
    gfx_mesh_name: 'HD Models & Sharpness',
    gfx_mesh_desc: 'Sculpted meshes and higher screen sharpness.',
    gfx_blur_name: 'Dodge Motion Blur',
    gfx_blur_desc: 'Subtle directional trail while dodging.',
    gfx_blur_locked:
      'Automatically locked by your system reduced-motion preference.',
    quick_shadows: 'Shadows',
    quick_bloom: 'Bloom',
    quick_grade: 'Grading',

    // HUD
    hud_lvl: 'LV {lvl}',
    hud_ult_pct: 'PERIHELION {pct}%',
    hud_ult_ready: '✦ PERIHELION [Q] · READY ✦',
    hud_ult_title_ready: 'Perihelion at 100% — Press [Q] to unleash {name}',
    hud_ult_title_charging: 'Perihelion ({pct}%) — Charges as you slay enemies',
    hud_upgrade_one: 'Upgrade ready (1)',
    hud_upgrade_many: 'Upgrades ready ({count})',
    hud_dodge_touch: 'DODGE',
    hud_tag_boss: 'BOSS',
    hud_tag_miniboss: 'MINI-BOSS',
    hud_tag_altar: 'ALTAR',
    hud_tag_portal: 'PORTAL',
    hud_tag_pillar: 'PILLAR',
    hud_slot_evolved: 'EVOLVED · MAX LEVEL',
    hud_slot_weapon_max: 'WEAPON · LV {lvl}/{max} (MAX)',
    hud_slot_weapon: 'WEAPON · LV {lvl}/{max}',
    hud_slot_passive_max: 'RELIC · LV {lvl}/{max} (MAX)',
    hud_slot_passive: 'RELIC · LV {lvl}/{max}',
    hud_slot_max_badge: 'MAX',
    ult_eyebrow: '✦ PERIHELION ZENITH ✦',
    boss_skip: 'Skip <kbd>SPACE</kbd>',
    boss_name: 'ARCHON OF THE SOLSTICE',
    boss_title: 'Sovereign of the Last Eclipse',

    // Level Up
    levelup_callout: '✦ LEVEL UP ✦',
    levelup_title: 'Level Up',
    levelup_title_chest: "Champion's Spoils",
    levelup_badge: '✦ Choose an upgrade ✦',
    levelup_badge_chest: '✦ Relic Chest · +35 Vitality ✦',
    levelup_hide: '✦ Hide and keep fighting <kbd>TAB</kbd>',
    levelup_hints: 'Click or press [1] [2] [3] to confirm · [TAB] to hide',
    card_evolution: '★ EVOLUTION ★',
    card_weapon_tag: 'WEAPON',
    card_buff_tag: 'BUFF',
    card_lvl_new: '{tag} · LV 1/{max}',
    card_lvl_up: '{tag} · LV {cur} → {next}/{max}',
    card_lvl_max: '{tag} · LV {cur} → {next}/{max} ★',
    choice_heal_title: 'Elixir of Ash',
    choice_heal_desc: 'Restores 40% of your max vitality and grants +25 gold.',
    choice_heal_badge: 'OFFERING',

    // Tutorial
    tut_eyebrow: '✦ First Vigil · {name} ✦',
    tut_title: 'Expedition Guide',
    tut_lead:
      'Survive the waves of the Eclipse, harvest souls to forge your arsenal, and ignite the ritual pillars.',
    tut_move_title: 'Movement & Aiming',
    tut_move_desc:
      'Move with WASD and aim with the mouse. On mobile: drag on the <strong>left</strong> to move and on the <strong>right</strong> to aim.',
    tut_dodge_keys: '<kbd>SPACE</kbd> <span>or DODGE</span>',
    tut_dodge_title: 'Dodge',
    tut_dodge_desc:
      'Roll with brief invulnerability to pass through projectiles and escape crowds.',
    tut_ult_keys: '<kbd>Q</kbd> <span>or ULT at 100%</span>',
    tut_ult_title: 'Perihelion (Ultimate)',
    tut_ult_desc:
      'Slay enemies to fill the gauge and unleash your archetype’s ultimate art.',
    tut_lvl_title: 'Level Ups',
    tut_lvl_desc:
      'Pick an upgrade or press <strong>Hide</strong> to keep moving and reopen it later without losing levels.',
    tut_cta: '✦ Begin Vigil ✦',

    // Pause
    pause_eyebrow: '✦ Vigil Halted ✦',
    pause_title: 'Paused',
    pause_tab_options: 'Options',
    pause_tab_arsenal: 'Arsenal',
    pause_resume: '✦ Resume ✦',
    pause_studio: '✦ Sandbox',
    pause_quit: 'Return to Sanctuary',
    pause_summary_hero: 'Hero',
    pause_summary_lvl: 'LV',
    pause_arsenal_evolved: 'EVOLVED',
    pause_arsenal_weapon_max: 'WEAPON · LV {lvl}/{max} (MAX)',
    pause_arsenal_weapon: 'WEAPON · LV {lvl}/{max}',
    pause_arsenal_passive_max: 'RELIC · LV {lvl}/{max} (MAX)',
    pause_arsenal_passive: 'RELIC · LV {lvl}/{max}',
    pause_arsenal_ult: 'PERIHELION · {pct}%',

    // Game Over
    over_eyebrow_win: '✦ Eclipse Vanquished · {name} ✦',
    over_eyebrow_loss: '✦ Vigil Extinguished · {name} ✦',
    over_title_win: 'Solstice Extinguished',
    over_title_loss: 'Ashes Scattered',
    over_sub_record: 'New record with {name}. Your gold now rests in the Sanctuary.',
    over_sub_normal: '{name} has ended their vigil. Collected gold awaits in the Sanctuary.',
    over_damage_title: '✦ Damage Breakdown by Weapon ✦',
    over_btn_menu: 'Return to Sanctuary',
    over_btn_endless: 'Continue Endless Mode',
    over_btn_retry_win: '✦ New Vigil ✦',
    over_btn_retry_loss: '✦ Try Again ✦',

    // Loading screen
    load_eyebrow: '✦ Treatise of the Eclipse · Folio IV ✦',
    load_title: 'The Perihelion',
    load_para1:
      '<span class="codex-dropcap" aria-hidden="true">P</span>erihelion is what the scribes call the orbital point where a star grazes the Sun and burns with utmost fury. When the Eclipse halted the sky, only the <strong>Ash Bearers</strong> tempered their blood to channel that instant.',
    load_para2:
      'By slaying the legions of the Solstice, these heroes draw their spirit closer to the solar corona until they shatter mortal limits and unleash their ultimate art.',
    load_status_init: 'Consecrating the Cathedral...',
    load_status_ready_touch: '✦ Tap the screen to continue ✦',
    load_status_ready_pc: '✦ Click or press any key to continue ✦',
    load_svg_aphelion: 'APHELION',
    load_svg_solstice: 'SOLSTICE',
    load_svg_perihelion: 'PERIHELION',
    load_svg_sub: 'closest orbit · utmost blaze',
    load_svg_fig: 'FIG. IV · CODEX OF THE BEARERS',

    // Studio Drawer
    studio_title: '✦ Sandbox',
    studio_hero_lbl: 'Switch Hero Live',
    studio_skins_lbl: "{name}'s Skins",
    studio_anims_lbl: 'Test Animations',
    studio_roll: 'Test Roll',
    studio_attack: 'Test Attack',
    studio_weapons_lbl: "{name}'s Abilities",
    studio_enemies_lbl: 'Spawn Enemies & Bosses',
    studio_tools_lbl: 'Tools',
    studio_god_on: 'Invincible: ON',
    studio_god_off: 'Invincible: OFF',
    studio_clear: 'Clear Arena',
    studio_ult: 'Charge Ultimate [Q]',
    studio_altar: 'Spawn Altar',
    studio_lowhp: 'Critical HP (Vignette)',
    studio_boss_lbl: 'Boss & Ritual Events',
    studio_ritual: '3 Pillars (G·P·R)',
    studio_portal: 'Burning Portal',
    studio_bossintro: 'Intro + Boss Zone',
    studio_bossphase2: 'Boss Phase II',
    studio_screens_lbl: 'Preview Screens & Events',
    studio_lvl: 'Level Up',
    studio_chest: 'Chest / Loot',
    studio_pause: 'Show Pause',
    studio_death: 'Show Defeat',
    studio_victory: '✦ Show Victory (Solstice)',

    // Toasts
    toast_studio: 'SANDBOX · INVINCIBLE MODE',
    toast_fs_already: 'Already playing in fullscreen mode',
    toast_fs_ios: 'On iOS/Safari: tap Share → "Add to Home Screen" for fullscreen',
    toast_fs_denied: 'Fullscreen is not permitted by this browser',
    toast_fs_blocked_mobile: 'Your browser blocked fullscreen · Try "Add to Home Screen"',
    toast_fs_blocked: 'Your browser blocked fullscreen mode',
    toast_fs_err_mobile: 'Tap Share → "Add to Home Screen" to play without browser bars',
    toast_fs_err: 'Could not enable fullscreen in this browser',
    toast_ritual: '✦ IGNITE THE 3 PILLARS (GREEN · PURPLE · RED) TO OPEN THE PORTAL ✦',
    toast_portal: '✦ BURNING PORTAL OPEN — STEP THROUGH TO FACE THE BOSS ✦',
    toast_evo: 'EVOLUTION: {name}',
    toast_max: '★ {name} AT MAX LEVEL ★',
    toast_endless: 'ENDLESS MODE ACTIVATED',
    toast_webgl_unavailable: 'WebGL is not available in this browser.',
    toast_upgrade_saved: 'UPGRADE SAVED · PRESS [TAB] OR THE TOP BUTTON TO OPEN',
    toast_level_queued: '✦ LEVEL UP QUEUED ({total}) · [TAB] TO OPEN ✦',
    toast_magnet: 'SOUL MAGNET ACTIVATED',
    floating_gold: '+{gain} GOLD',
    wave_2: 'WAVE II — THE ACOLYTES AWAKEN',
    wave_3: 'WAVE III — SKELETON MONKS & GOLEMS',
    wave_4: 'WAVE IV — ASHEN LEGION',
    wave_5: 'THE ECLIPSE CLOSES IN...',
    toast_miniboss: 'OSSUARY ARCHMAGE APPEARS!',
    toast_boss_spawn: 'FINAL BOSS: ARCHON OF THE SOLSTICE',
    toast_altar_spawn: '✦ AN ALTAR OF ASH HAS AWAKENED ✦',
    skip_to_game: 'Skip to game',
    studio_enemy_wisp: 'Shadow',
    studio_enemy_acolyte: 'Acolyte',
    studio_enemy_golem: 'Golem',
    studio_enemy_cultist: 'Cultist',
    studio_enemy_miniboss: 'Champion',
    studio_enemy_boss: 'Archon Boss',
  },
} as const;

export type I18nKey = keyof typeof UI_STRINGS.es;

export function t(key: I18nKey, vars?: Record<string, string | number>): string {
  const raw: string = UI_STRINGS[currentLang][key] ?? UI_STRINGS.es[key];
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

// ============================================================================
// Graphics labels & summaries
// ============================================================================
const GFX_PIN_LABELS: Record<Language, Record<GraphicsPresetId, string>> = {
  es: {
    low: 'Gráficos Bajos',
    medium: 'Gráficos Medios',
    high: 'Gráficos Altos',
    custom: 'Gráficos Personalizados',
  },
  en: {
    low: 'Low Graphics',
    medium: 'Medium Graphics',
    high: 'High Graphics',
    custom: 'Custom Graphics',
  },
};

const GFX_HINT_LABELS: Record<Language, Record<GraphicsPresetId, string>> = {
  es: {
    low: 'Máx. FPS · PBR ligero',
    medium: 'PBR · Sombras 1K · Bloom suave',
    high: 'Bloom HDR · Sombras 2K · Bruma',
    custom: 'Ajuste personalizado',
  },
  en: {
    low: 'Max FPS · Light PBR',
    medium: 'PBR · 1K Shadows · Soft Bloom',
    high: 'HDR Bloom · 2K Shadows · Fog',
    custom: 'Custom configuration',
  },
};

const GFX_TIER_DESCRIPTIONS: Record<Language, Record<GraphicsQuality, string>> = {
  es: {
    low: 'Nivel base ligero: ruido procedural básico, sin mapas de normales ni oclusión de contacto, DPR 1×.',
    medium: 'Nivel base equilibrado: ruido procedural, mapas PBR (normales y rugosidad) y oclusión de contacto.',
    high: 'Nivel base cinematográfico: ruido procedural, mapas PBR completos, oclusión de contacto HD y barniz selectivo en vidrios y cristales.',
  },
  en: {
    low: 'Lightweight base tier: basic procedural noise, no normal maps or contact occlusion, 1× DPR.',
    medium: 'Balanced base tier: procedural noise, PBR maps (normal & roughness), and contact occlusion.',
    high: 'Cinematic base tier: procedural noise, full PBR maps, HD contact occlusion, and selective clearcoat on glass & crystals.',
  },
};

export function getGfxPinLabel(preset: GraphicsPresetId): string {
  return GFX_PIN_LABELS[currentLang][preset];
}

export function getGfxHintLabel(preset: GraphicsPresetId): string {
  return GFX_HINT_LABELS[currentLang][preset];
}

export function getGfxTierDescription(tier: GraphicsQuality): string {
  return GFX_TIER_DESCRIPTIONS[currentLang][tier];
}

// ============================================================================
// Catalog localization (Heroes, Weapons, Passives, Meta Upgrades, Ultimates)
// ============================================================================
const HERO_TITLES_EN: Record<CharacterId, string> = {
  vaelen: 'Ember Inquisitor',
  lyra: 'Runic Weaver',
  kael: 'Crimson Alchemist',
  tsuki: 'Ashen Ronin',
  jayce: 'Lightning Sovereign',
};

export function getHeroTitle(id: CharacterId): string {
  return currentLang === 'en' ? HERO_TITLES_EN[id] : CHARACTER_MAP[id].title;
}

const ULTIMATES_EN: Record<CharacterId, { name: string; callout: string; subtitle: string }> = {
  vaelen: {
    name: 'Solstice Scythe',
    callout: 'LET JUDGMENT FALL',
    subtitle: 'Vaelen consecrates his scythe and unleashes solar judgment from above',
  },
  lyra: {
    name: 'Astral Supernova',
    callout: 'SUPERNOVA',
    subtitle: 'Lyra collapses the void into an emerald supernova',
  },
  kael: {
    name: 'Absolute Transmutation',
    callout: 'LET IT ALL BURN',
    subtitle: 'Kael dissolves the entire cathedral in alchemical fire',
  },
  tsuki: {
    name: 'Dimensional Slash',
    callout: 'VOID CLEAVE',
    subtitle: 'Tsuki splits reality and awakens Void Edge for 5s',
  },
  jayce: {
    name: 'Excelsior',
    callout: 'EXCELSIOR',
    subtitle: 'Jayce ascends in a thunderous storm and unleashes lightning judgment',
  },
};

export function getUltimateText(id: CharacterId): { name: string; callout: string; subtitle: string } {
  return currentLang === 'en' ? ULTIMATES_EN[id] : ULTIMATE_NAMES[id];
}

const WEAPONS_EN: Record<
  WeaponId,
  { name: string; evolvedName?: string; description: string; evolvedDescription?: string }
> = {
  scythe: {
    name: 'Ash Scythe',
    evolvedName: 'Eclipse Scythe',
    description: 'Wide frontal crescent slash. Gains edge and reach as it levels.',
    evolvedDescription: 'Evolution · 360° solar cleave that drains vital essence on hit.',
  },
  golden_wave: {
    name: 'Golden Wave',
    evolvedName: 'Gilded Eclipse',
    description: 'Launches a cutting golden crescent forward that pierces hordes.',
    evolvedDescription: 'Evolution · Twin giant golden cleaves that tear through everything.',
  },
  whirlwind: {
    name: '360° Whirlwind',
    evolvedName: 'Steel Hurricane',
    description: 'Spin 360° unleashing a devastating circular sweep around you.',
    evolvedDescription: 'Evolution · Continuous blazing steel spin clearing the entire perimeter.',
  },
  nova: {
    name: 'Seal Nova',
    evolvedName: 'Crimson Judgment',
    description: 'Expanding crimson pulse that damages and halts nearby hordes.',
    evolvedDescription: 'Evolution · Twin wide-radius inquisitorial pulses that restore vitality.',
  },
  ember_spears: {
    name: 'Ember Spears',
    evolvedName: "Inquisitor's Rain",
    description: 'Hurls blazing bronze spears in a fan that pierce entire ranks.',
    evolvedDescription: 'Evolution · Relentless volley of high-piercing solar spears.',
  },
  orbs: {
    name: 'Eclipse Orbs',
    evolvedName: 'Solstice Ring',
    description: 'Energy spheres orbiting around you that repel advancing foes.',
    evolvedDescription: 'Evolution · Perpetual wide-radius astral crown with heavy knockback.',
  },
  arcane_beam: {
    name: 'Eclipse Beam',
    evolvedName: 'Solstice Ray',
    description: 'Fires a focused arcane beam toward your aim, piercing enemies.',
    evolvedDescription: 'Evolution · Massive extreme-range astral beam with high critical damage.',
  },
  gravity_well: {
    name: 'Eclipse Vortex',
    evolvedName: 'Astral Singularity',
    description: 'Opens a gravity well that pulls enemies together before imploding.',
    evolvedDescription: 'Evolution · Colossal well that gathers entire hordes and detonates massively.',
  },
  lightning: {
    name: 'Rune Lightning',
    evolvedName: 'Eclipse Storm',
    description: 'Instant overhead discharge that strikes a nearby area with thunder.',
    evolvedDescription: 'Evolution · Continuous storm of high-voltage chained lightning.',
  },
  arcane_orbs: {
    name: 'Runic Spheres',
    evolvedName: 'Astral Constellation',
    description: 'Fires homing arcane orbs that seek the nearest enemy.',
    evolvedDescription: 'Evolution · Relentless barrage of piercing astral spheres.',
  },
  flask: {
    name: 'Crimson Flask',
    evolvedName: 'Alchemical Inferno',
    description: 'Throws an incendiary red flask. Upgrading throws up to 3 in a fan.',
    evolvedDescription: 'Evolution · Volley of 5 wide-radius incendiary flasks.',
  },
  alchemical_blast: {
    name: 'Pressure Blast',
    evolvedName: 'Crimson Detonation',
    description: 'Detonates an alchemical circle around you that blasts hordes away.',
    evolvedDescription: 'Evolution · Massive shockwave that clears the screen and scorches foes.',
  },
  knives: {
    name: 'Iron Knives',
    evolvedName: 'Storm of Blades',
    description: 'Throws a fan of razor-sharp knives toward your aim.',
    evolvedDescription: 'Evolution · Unending piercing fan of critical steel.',
  },
  miasma: {
    name: 'Alchemical Miasma',
    evolvedName: 'Crucible Plague',
    description: 'Leaves corrosive pools of alchemical gas that melt pursuing foes.',
    evolvedDescription: 'Evolution · Giant toxic clouds with rapid corrosion and wide reach.',
  },
  acid_vials: {
    name: 'Quicksilver Vials',
    evolvedName: 'Mercury Rain',
    description: 'Fires homing mercury capsules that pierce and corrode enemies.',
    evolvedDescription: 'Evolution · Piercing corrosive barrage cutting through whole hordes.',
  },
  katana: {
    name: 'Ashen Katana',
    evolvedName: 'Broken Moon Edge',
    description:
      'Precise downward slash. Dodging charges Iai Draw (horizontal slash to cursor); Perfect Dodge guarantees a crit.',
    evolvedDescription:
      'Evolution · Every slash releases a silver echo and dash slash detonates a lunar wave.',
  },
  shadow_clone: {
    name: "Ronin's Shadow",
    evolvedName: 'Eclipse Legion',
    description:
      'Every 9s (−1s per level) summons an ash shadow that performs a 360° cleave before vanishing.',
    evolvedDescription:
      'Evolution · Summons 2 simultaneous shadows unleashing crimson-silver cleaves and ink bursts.',
  },
  cold_moon_thrust: {
    name: 'Cold Moon Thrust',
    evolvedName: "Crow's Flash",
    description:
      'Blazingly fast long-range linear cut piercing lined-up hordes and leaving silver sparks.',
    evolvedDescription:
      'Evolution · Rapid volley of 3 extreme-range piercing thrusts that slow hordes.',
  },
  soul_lantern: {
    name: 'Soul Lantern',
    evolvedName: 'Devouring Lantern',
    description:
      "Ignites a flame on a random foe; striking it explodes in AoE and cuts Ronin's Shadow cooldown by −1s.",
    evolvedDescription:
      'Evolution · Marks 2 foes at once; explosions spread the flame and restore vitality.',
  },
  oni_presence: {
    name: 'Oni Presence',
    evolvedName: 'Black Blood Mask',
    description:
      'Defensive pulse of ink and crimson that knocks back and exposes foes (+45% Cold Moon Thrust crit).',
    evolvedDescription:
      'Evolution · Twin terror pulses that violently repel, inflict bleed, and restore vitality.',
  },
  spear: {
    name: 'Spear of Hubris',
    evolvedName: 'Electric Solstice Spear',
    description:
      'Piercing electric thrust toward the cursor. Dashing charges in lightning and boosts reach.',
    evolvedDescription:
      'Evolution · Absolute pierce with a voltaic scar and chained lightning arcs on crits.',
  },
  ego_aegis: {
    name: 'Aegis of Ego',
    evolvedName: "Immortal's Crown",
    description:
      'Voltaic spearheads orbiting Jayce, shocking and knocking back anyone who draws near.',
    evolvedDescription:
      'Evolution · Perpetual crown of 5 high-speed electric spears chaining shocks.',
  },
  thunder_javelin: {
    name: 'Lightning Bolts',
    evolvedName: 'Olympus Storm',
    description:
      'Fires focused lightning bolts at the strongest enemies, discharging in an area on impact.',
    evolvedDescription:
      'Evolution · Rapid volley of high-voltage bolts that pierce and chain between targets.',
  },
  volt_flurry: {
    name: 'Chain Thrust',
    evolvedName: 'Arc of Olympus',
    description:
      'Electric thrust that unleashes a chaining voltaic arc from enemy to enemy on hit.',
    evolvedDescription:
      'Evolution · Long-range voltaic arc jumping up to 6 targets with guaranteed crits.',
  },
  supremacy_field: {
    name: 'Voltaic Ascension',
    evolvedName: 'Body of Lightning',
    description:
      "Energizes Jayce's limbs in a living electric aura (+22–45% damage) discharging arcs at nearby foes.",
    evolvedDescription:
      'Evolution · Permanent high-voltage overload (+55% damage, +15% speed) with constant chained arcs.',
  },
};

export function getWeaponText(id: WeaponId): {
  name: string;
  evolvedName?: string;
  description: string;
  evolvedDescription?: string;
} {
  if (currentLang === 'en') return WEAPONS_EN[id];
  const d = WEAPONS[id];
  return {
    name: d.name,
    evolvedName: d.evolvedName,
    description: d.description,
    evolvedDescription: d.evolvedDescription,
  };
}

const PASSIVES_EN: Record<PassiveId, { name: string; description: string }> = {
  ember_heart: {
    name: 'Ember Edge',
    description: '+18% damage with all weapons per rank.',
  },
  hourglass: {
    name: 'Hourglass',
    description: '−10% cooldown time per rank.',
  },
  gravity_tome: {
    name: 'Gravity Tome',
    description: '+28% soul pickup radius and +12% area per rank.',
  },
  ash_boots: {
    name: 'Ashen Boots',
    description: '+12% movement speed per rank.',
  },
  crimson_chalice: {
    name: 'Crimson Chalice',
    description: '+25 max vitality and slow blood regeneration.',
  },
  obsidian_lens: {
    name: 'Obsidian Lens',
    description: '+9% critical chance and +25% critical damage.',
  },
};

export function getPassiveText(id: PassiveId): { name: string; description: string } {
  if (currentLang === 'en') return PASSIVES_EN[id];
  const d = PASSIVES[id];
  return { name: d.name, description: d.description };
}

const META_EN: Record<MetaUpgradeId, { name: string; description: string }> = {
  vitality: { name: 'Vitality', description: '+15 permanent max vitality' },
  might: { name: 'Might', description: '+8% permanent damage' },
  swiftness: { name: 'Swiftness', description: '+6% permanent speed' },
  greed: { name: 'Greed', description: '+20% gold collected' },
};

export function getMetaText(id: MetaUpgradeId): { name: string; description: string } {
  if (currentLang === 'en') return META_EN[id];
  const d = META_UPGRADES.find((m) => m.id === id)!;
  return { name: d.name, description: d.description };
}

export const BOSS_INTRO_TEXTS_EN: string[] = [
  '“You have come this far, sinner.”',
  '“You believe the Eclipse is a plague you must extinguish... yet every ash in this cathedral upholds a pact older than your blood.”',
  '“If you shatter the Solstice, you will not bring the dawn: you will awaken what the shadow kept asleep.”',
  '“You may still turn back... or bear the weight of meddling in an order far beyond you.”',
];

export function getBossName(kind: 'miniboss' | 'boss'): string {
  if (kind === 'boss') {
    return currentLang === 'en' ? 'Archon of the Solstice' : 'Arconte del Solsticio';
  }
  return currentLang === 'en' ? 'Ossuary Archmage' : 'Archimago Osario';
}

/** Applies all static data-i18n / data-i18n-html / data-i18n-title / data-i18n-aria attributes inside `root`. */
export function applyStaticTranslations(root: HTMLElement): void {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n') as I18nKey | null;
    if (key && key in UI_STRINGS.es) {
      el.textContent = t(key);
    }
  });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html') as I18nKey | null;
    if (key && key in UI_STRINGS.es) {
      el.innerHTML = t(key);
    }
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title') as I18nKey | null;
    if (key && key in UI_STRINGS.es) {
      el.title = t(key);
    }
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria') as I18nKey | null;
    if (key && key in UI_STRINGS.es) {
      el.setAttribute('aria-label', t(key));
    }
  });
}
