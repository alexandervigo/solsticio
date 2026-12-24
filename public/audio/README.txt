# Carpeta de Audio Personalizado — Solsticio

El juego detecta y carga automáticamente tus propios archivos de música y efectos de sonido si los colocás en estas carpetas (sin tocar código). Si un archivo no existe, el motor usa el sintetizador procedural integrado como respaldo.

## 1. Soundtrack (Menú Principal + Exploración + Crossfade de Jefe)
Colocá tus pistas en `public/audio/music/` (soporta `.mp3`, `.ogg` o `.wav`):
  - `public/audio/music/menu.mp3`       -> Música del Menú Principal (Santuario / Selección de Héroe)
  - `public/audio/music/soundtrack.mp3` -> Música principal durante la partida en la catedral
  - `public/audio/music/boss.mp3`       -> Música épica del Jefe Final (Arconte del Solsticio) con crossfade automático

## 2. Efectos de Sonido (SFX de ataques y combate)
Colocá cualquiera de estos archivos en `public/audio/sfx/` (.mp3, .ogg o .wav):
  - slash.mp3       -> Corte de Hoz / Espada / Torbellino / Dash
  - needle.mp3      -> Cuchillos de Hierro / Agujas
  - energy.mp3      -> Bolas de energía arcana (Lyra)
  - lightning.mp3   -> Relámpago / Trueno cenital
  - flask.mp3       -> Frasco Carmesí (cristal + fuego)
  - nova.mp3        -> Onda de Sello / Estallido
  - hit.mp3         -> Impacto normal en enemigos
  - crit.mp3        -> Impacto crítico
  - levelup.mp3     -> Subida de nivel
  - boss_horn.mp3   -> Aparición de Jefe / Mini-jefe
