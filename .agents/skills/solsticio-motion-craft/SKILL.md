---
name: solsticio-motion-craft
description: >-
  Use this skill whenever designing, implementing, refactoring, or auditing 3D
  character locomotion, combat choreography, transitions, hit reactions, or
  boss movement (especially el Arconte del Solsticio) in Solsticio
  (`src/game/render/animator3d.ts`, `materials3d.ts`, `entitySync3d.ts`,
  `heroes3d.ts`, `enemies3d.ts`). Enforces the 13 biomechanical motion
  principles—including inertialization, gait, foot locking, kinetic chains,
  motion warping, and active ragdoll—with zero per-frame allocations.
---

# Solsticio Motion Craft — 13 Principios Biomecánicos para Héroes y el Arconte

Esta skill eleva las animaciones procedurales y skinned de Solsticio (`Rig3D` y `ExternalSkinnedPose` en `src/game/render/animator3d.ts`) de ciclos rígidos a movimiento con **masa, intención, continuidad y fisicalidad** dignos de un action-RPG oscuro.

Se aplica tanto a los **héroes** (Vaelen, Lyra, Kael, Tsuki, Jayce) como a los enemigos y al **Arconte del Solsticio** (`isBoss`, `bossAnimKind`).

> **Invariante absoluto de rendimiento:** Toda la matemática de estado (velocidad angular, inercia, offsets de inertialization, springs secundarios, foot-lock) vive en buffers numéricos prealocados dentro de `rig.animState` (`materials3d.ts`) o constantes scratch a nivel de módulo en `animator3d.ts`. **Cero `new THREE.Vector3/Quaternion/Euler`** dentro de `animateRig()`.

---

## Los 13 Principios Biomecánicos (Adaptados a Solsticio)

### 1. Gait — Zancada Real (Talón → Planta → Punta)
Nunca mover las piernas como tijeras simétricas (`sin(walkPhase)` puro). Una pisada real tiene **fases asimétricas**:
- **Heel strike (impacto de talón):** La pierna adelantada entra casi extendida, rodilla con ligera flexión amortiguadora y tobillo dorsiflexionado (`footPitch < 0`).
- **Stance / Weight transfer (apoyo):** La cadera (`body` / `hips`) desciende ligeramente en el punto medio de apoyo y se desplaza lateralmente hacia la pierna cargada (`hipSwayX`).
- **Toe-off (despegue de punta):** La pierna trasera empuja hacia atrás con extensión de rodilla y flexión plantar del tobillo (`footPitch > 0`).
- **Swing (recobro):** La rodilla (`leftShin` / `rightShin`) se flexiona pronunciadamente al despegar para no arrastrar el pie por el suelo.
- **Arconte del Solsticio:** Zancada lenta, asimétrica y monumental (`intro_walk_drag`, persecución). Cada heel strike debe marcar un asentamiento pesado de cadera y un pulso sutil de cámara/polvo si corresponde.

### 2. Foot Locking — Cada Pisada Queda Donde Aterriza
El patinaje de pies (*foot sliding*) destruye la ilusión de peso.
- **Sincronización fase ↔ desplazamiento real:** `walkPhase` debe avanzar en función de la **distancia recorrida real** (`Δdist / strideLength`), nunca de un timer fijo desacoplado de la velocidad de movimiento.
- **Planting window:** Durante la fase de apoyo (`stance`), el pie de soporte debe desplazarse hacia atrás en espacio local exactamente al ritmo en que `root` avanza en mundo (o bloquear su objetivo en mundo mediante IK de 2 huesos si el rig tiene `leftLeg`/`leftShin` con solver).
- **Giro en el sitio (pivot turn) y detenciones:** Al frenar (`moveBlend -> 0`), completar el asentamiento del pie activo en vez de congelar las piernas abiertas en el aire.
- **Arconte:** En `intro_throne_rise` (pie derecho haciendo palanca), `intro_walk_drag` y el frenado post-`dash_run`, el pie delantero debe clavarse firme antes de girar el torso.

### 3. Counter-Rotation — Hombros Giran Contra Caderas
Caminar o correr sin contra-rotación se ve robótico.
- Cuando la cadera adelanta la pierna derecha (`hips.rotation.y > 0`), el pecho/hombros (`torso.rotation.y` / `chest`) rotan en sentido opuesto (`< 0`) para cancelar el momento angular.
- **Estabilización de cabeza (`head`):** La cabeza aplica contra-rotación parcial respecto al torso para mantener la mirada fija en el objetivo (`facingX/Y`) durante carreras, giros y wind-ups (especialmente visible en `intro_shoulder_gaze` del Arconte y el sprint cazador de Kael/Tsuki).
- **Diferenciación por peso:**
  - *Vaelen / Arconte:* Contra-rotación amplia y lenta, liderada por el peso del arma a una o dos manos.
  - *Kael / Tsuki:* Contra-rotación seca y rápida desde un centro de gravedad bajo.
  - *Lyra:* Sutil y fluida; el torso flota con leve torsión elegante mientras el báculo guía.

### 4. Overlapping Action — Capas, Plumas, Cabello y Adornos Llegan Tarde
Las partes secundarias no siguen la pose del cuerpo en el mismo frame: **reaccionan con retraso e inercia** (*follow-through & drag*).
- Aplicar un integrador de resorte amortiguado de 2º orden (o filtro exponencial con velocidad persistente en `rig.animState`) sobre:
  - `cape` (y vértices de `capeGeo`), `hair`, `kasaTassels`, `skirtLeft`/`skirtRight`, `sayaPivot`, `leftWing`/`rightWing`, frascos/borlas, y el manto/estandartes del Arconte.
- **Regla de fase:** Cuando el torso frena bruscamente tras un ataque o dash, la capa y las plumas siguen viajando hacia adelante 80–160 ms extra antes de caer por gravedad.
- **Excitación por velocidad:** Inyectar tanto la velocidad lineal (`moveSpeed`) como la velocidad angular (`turnVel`) y los impulsos de ataque/dash en los springs secundarios.

### 5. Additive Lean — Inclinación Hacia el Giro y la Aceleración
El cuerpo se inclina físicamente hacia las fuerzas centrífugas y de aceleración en vez de mantenerse vertical como un cilindro.
- **Turn lean (roll lateral):** Calcular `turnVel = angleDelta(yaw, prevYaw) / dt` suavizado en `rig.animState`. Aplicar una inclinación aditiva en `Z` (`body.rotation.z` / `torso.rotation.z`) hacia el interior de la curva proporcional a `turnVel * moveBlend`.
- **Accel / Decel pitch:** Al arrancar o esprintar (`moveForwardDot`), inclinar el torso hacia adelante; al frenar bruscamente o retroceder (`backBlend`), reclinar levemente el torso para absorber el impulso.
- **Strafe bank:** Usar `moveRightDot` / `strafeBlend` para ladear cadera y hombros en desplazamientos laterales.
- **Arconte:** En `dash_run`, el cuerpo inclina su masa hacia el vector de carga; en giros pesados durante persecución, los hombros se ladean levemente antes de que el hacha complete el arco.

### 6. Stride Warping — La Zancada Se Estira al Acelerar
No acelerar solo la frecuencia del ciclo al subir la velocidad (efecto "dibujo animado corriendo rápido").
- Escalar **amplitud de zancada** (`strideAmp`), **elevación de rodilla** (`kneeLift`) e **inclinación frontal** (`forwardLean`) con el factor de velocidad normalizado (`speedRatio = currentSpeed / baseRunSpeed`):
  - Velocidad baja (caminata / acecho): pasos cortos, cadera más alta, torso erguido.
  - Velocidad alta (sprint / buff eléctrico de Jayce / `dash_run` del Arconte): zancada estirada, mayor extensión de muslo y brazo, frecuencia modulada suavemente (`freq ~ sqrt(speedRatio)` mientras `amp ~ clamp(speedRatio, 0.45, 1.35)`).

### 7. Anticipation — Preparación Visible Antes de Cada Explosión *(Adaptado: Sin Saltos)*
Solsticio **no tiene mecánica de salto**, por lo que la anticipación se aplica a toda acción explosiva en tierra:
- **Dash / Roll (`dodgeProgress`):** Compresión breve inicial (descenso de cadera + torsión contraria) en los primeros `0.00 -> 0.14` antes de lanzarse al roll, quickstep o vuelo relámpago.
- **Ataques pesados y combos (`attackProgress`):** En `0.00 -> 0.24`, el cuerpo se enrosca en dirección opuesta al golpe (cadera baja, hombro atrasado, arma cargada atrás).
- **Ultimates (`ultProgress`):** Caída de centro de gravedad o inhalación profunda de pecho antes de liberar la descarga.
- **Arconte (`dash_charge`, `axe_slam`, `solar_cross`, `intro_throne_rise`):** Fase de lectura clara y amenazante (hunde rodillas, retrae el hacha solar, abre el pecho) que sirve simultáneamente de **telegraph justo para el jugador** y de peso cinematográfico.

### 8. Hang Time — Suspensión Dramática en el Ápex *(Adaptado: Sin Saltos)*
Aunque no haya salto libre, el concepto de *hang time* (ralentizar/flotar brevemente en el punto muerto superior para vender masa y drama) es clave en:
- **Ápex de ataques pesados (`axe_slam` del Arconte, guadañazo vertical de Vaelen):** Al llegar el arma al punto más alto del alzado, usar una curva con meseta suave (*ease-out → micro-hold → snap-in*) durante ~60–110 ms antes de desplomar el filo con aceleración brutal.
- **Ascensión de Ultimates (`ultProgress`, p. ej. EXCELSIOR de Jayce) y Dash aéreo/etéreo (Lyra/Jayce):** Suavizar la velocidad vertical cerca del pico (`sin(t * PI)` achatado en el ápex) para que el personaje "flote" un instante antes de caer o golpear.
- **Arconte (`spiral_cast`, `axe_slam`):** Ese micro-instante suspendido en la cima del golpe hace que el impacto se sienta diez veces más pesado.

### 9. Landing Recovery — Absorción en Rodillas y Asentamiento de Peso *(Adaptado: Sin Saltos)*
Sin saltos, la recuperación de impacto se aplica a **todo aterrizaje de inercia**:
- **Fin de Dash / Roll (`dodgeProgress` último 20–25%):** Al salir de la evasión, las rodillas (`leftLeg`/`leftShin`, `rightLeg`/`rightShin`) absorben la carga flexionándose, la cadera (`body.position.y`) baja un instante y remonta con resorte amortiguado; el torso se endereza un tiempo después.
- **Fin de golpe pesado / Slam (`axe_slam`, `dash_cleave`, fin de `ultProgress`):** El arma toca suelo o frena el arco; el cuerpo absorbe el retroceso con una ligera flexión de rodillas y un leve rebote amortiguado en `weaponPivot` y hombros antes de volver a guardia.
- **Arconte:** Tras `dash_cleave` o `axe_slam`, una recuperación pesada con rodillas dobladas y pecho agitado refuerza su escala colosal y abre la ventana de castigo del jugador.

### 10. Motion Warping — El Movimiento Se Adapta al Objetivo y al Terreno
En lugar de reproducir un desplazamiento o lunge fijo que deja al personaje corto o atravesando al rival/muro:
- **Warp hacia el objetivo / punto de impacto:** Cuando un ataque con desplazamiento (`dash_horizontal`, estocada, `dash_run` → `dash_cleave` del Arconte) tiene una distancia objetivo conocida (`targetDist`), modular la extensión del paso, la inclinación del torso y el alcance del brazo/arma proporcionalmente para que el filo conecte limpiamente en el frame de impacto.
- **Warp en bordes de arena / obstáculos:** Si la trayectoria se recorta contra el límite de `bossArena` o un pilar, comprimir la fase de desplazamiento y adelantar suavemente el frenado/recuperación en vez de correr "contra una pared invisible".
- **Arconte (`intro_throne_rise` y `dash_cleave`):** Alinear la posición de caderas/pies con la geometría real del trono y modular el arco final del cleave según la distancia actual al jugador.

### 11. Inertialization — Un Movimiento Se Funde en el Siguiente *(CRÍTICO)*
**Este es uno de los pilares más importantes de Solsticio.** Nunca debe haber cortes secos (*pop* o *snap*) al pasar de `idle ↔ run ↔ attack ↔ dodge ↔ ult ↔ hit ↔ bossAnimKind`.

A diferencia del *cross-fading* tradicional (que evalúa dos animaciones completas a la vez), la **Inertialization** evalúa solo la **pose destino actual** y le suma un **offset residual decaimiento-cero** capturado en el instante exacto de la transición:

1. **Al detectar cambio de estado** (p. ej., `prevState !== nextState`, o al terminar `dodgeProgress`/`attackProgress`, o al cambiar `bossAnimKind`):
   - Para cada canal relevante (`body.posY`, `body.rotXYZ`, `torso.rotXYZ`, `head.rotXYZ`, `arms/forearms`, `legs/shins`, `weaponPivot.rotXYZ` — o sus equivalentes en `skinnedPose`):
   - Guardar el **offset inicial**: `x0 = lastAppliedValue - newTargetValue`
   - Guardar la **velocidad inicial**: `v0 = clamp(lastVelocity, -maxVel, maxVel)` (evitar que una velocidad opuesta cause overshoot excesivo: si `x0 * v0 > 0`, acotar o anular `v0`).
   - Fijar duración de fusión `T` según la transición:
     - `idle ↔ run`: `0.14–0.22 s`
     - `attack → run/idle`: `0.16–0.24 s`
     - `dodge → run/attack`: `0.10–0.16 s` (reactivo pero fluido)
     - `bossAnimKind A → B` (Arconte): `0.22–0.38 s` (peso monumental)
2. **En cada frame (0 GC, solo floats en `Float32Array` prealocado en `rig.animState`):**
   - Evaluar un decaimiento suave (polinomio cúbico/quíntico de inertialization o spring críticamente amortiguado):
     ```ts
     // Decaimiento críticamente amortiguado (0 GC, estable para cualquier dt)
     // halfLife en segundos (ej. 0.045 para combates ágiles, 0.085 para el Arconte)
     function dampInertialOffset(
       x: number,
       v: number,
       halfLife: number,
       dt: number,
       out: Float32Array,
       idx: number
     ): void {
       const y = (0.6931472 * 2) / Math.max(halfLife, 0.001);
       const j0 = x;
       const j1 = v + j0 * y;
       const e = Math.exp(-y * dt);
       out[idx] = e * (j0 + j1 * dt);
       out[idx + 1] = e * (v - j1 * y * dt);
     }
     ```
   - Aplicar: `finalAngle = newTargetAngle + offset`.
   - Guardar `lastAppliedValue` y `lastVelocity` para la próxima transición.
3. **Regla de oro:** El reset de joints al inicio de `animateRig()` define la **pose objetivo limpia**; la capa de inertialization se aplica **al final**, justo antes de actualizar las telas/capas secundarias, para que ningún `return` temprano (como `dodgeProgress > 0` o `bossAnimKind`) rompa la continuidad.

### 12. Kinetic Chain — El Golpe Nace en el Pie
Un ataque nunca debe mover solo el brazo y el arma mientras el resto del cuerpo permanece quieto. La energía viaja **de abajo hacia arriba con desfase temporal (phase lag)**:
1. **Pie de apoyo y piernas (`t = 0.00`):** Se planta el pie delantero y rota la pierna trasera para generar torque contra el suelo.
2. **Caderas (`t + 0.04`):** Las caderas (`body` / `hips`) inician el giro explosivo hacia el objetivo.
3. **Torso y hombros (`t + 0.08`):** El pecho (`torso` / `chest`) desenrosca el resorte acumulado en la anticipación.
4. **Hombro y brazo (`t + 0.12`):** El brazo acelera arrastrado por la rotación del torso.
5. **Antebrazo y muñeca / `weaponPivot` (`t + 0.16`):** El látigo final del arma alcanza la velocidad pico en el frame exacto de impacto (y se alinea con el hitstop / VFX de corte).
- **Aplicación directa:**
  - *Vaelen:* Pie plantado → giro de cadera → torsión de pecho → guadaña arrastrada por inercia que latiguea al final.
  - *Tsuki:* Cadera seca → hombro → desenfunde/corte de katana con *snap* en muñeca.
  - *Jayce:* Empuje de pierna trasera → rotación de pecho → deslizamiento de lanza (`spearSlide`) → estocada.
  - *Arconte:* Paso pesado → torsión del torso acorazado → hombros → hacha solar monumental llegando tarde con máximo momento angular.

### 13. Active Ragdoll — El Cuerpo Se Pliega Alrededor del Golpe
En vez de responder a un golpe solo con un flash blanco (`hitFlash`), el personaje y los enemigos reaccionan físicamente **en torno al punto y dirección del impacto**, manteniendo tono muscular activo:
- **Hit-react aditivo direccional (en combate vivo):**
  - Al recibir daño, inyectar un impulso direccional en `rig.animState` (`hitImpulseX`, `hitImpulseZ`, `hitTimer`) según el vector del atacante hacia la víctima (en espacio local del personaje).
  - Un golpe frontal hunde el pecho hacia atrás (`torso.rotation.x < 0`), echa la cabeza atrás (`head.rotation.x`) y abre brevemente los hombros; un golpe lateral pliega el torso hacia el costado impactado (`torso.rotation.z` + `torso.rotation.y`).
  - La pose animada base sigue corriendo debajo y "lucha" por recuperar el equilibrio mediante un resorte amortiguado (**active ragdoll light**).
- **Escala por masa / poise:**
  - *Héroes ligeros (Lyra, Kael, Tsuki):* Flinch rápido y notorio, recuperación ágil (~160–220 ms).
  - *Héroes pesados (Vaelen, Jayce):* Flinch contenido de hombros/cabeza, postura firme.
  - *Arconte del Solsticio:* Alta tenacidad (*poise*). Golpes normales producen solo un micro-estremecimiento de cabeza/hombro (sin interrumpir su cadena cinética); impactos críticos, ultimates o rupturas de postura provocan un pliegue pesado de torso y rodillas.
- **Colapso / Muerte:** Al morir, reducir progresivamente la rigidez del resorte muscular (`stiffness: 1 -> 0`) mientras el impulso del golpe final pliega el torso, la cabeza y los brazos antes de caer, evitando muertes "estatua que cae de costado".

---

## Matriz Rápida: Héroes vs. Arconte

| Principio | Vaelen (Pesado) | Lyra (Etérea) | Kael / Tsuki (Ágil) | Jayce (Skinned) | Arconte (Boss) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Gait & Foot Lock** | Paso largo y pesado, heel strike marcado | Deslizamiento suave, bajo stomp | Zancada baja, rápida y seca | Carrera atlética balanceada | Marcha lenta y sísmica (`intro_walk_drag`) |
| **Counter-Rotation** | Amplia, lenta, guiada por guadaña | Sutil, elegante | Seca y compacta | Pronunciada con lanza | Masiva, cabeza fija en el jugador |
| **Additive Lean** | Moderado con inercia pesada | Flotante, suave | Agresivo en curvas y quicksteps | Aerodinámico en dash relámpago | Pesado en `dash_run`, leve en giros |
| **Inertialization `halfLife`** | `0.065 s` | `0.075 s` | `0.042 s` | `0.050 s` | `0.090 s` |
| **Kinetic Chain Lag** | Alto (arma llega tarde) | Medio-fluido (báculo guía) | Corto y explosivo | Lanza desliza al final | Muy alto (hacha solar colosal) |
| **Active Ragdoll Poise** | Alto | Bajo-medio | Medio | Medio-alto | Muy alto (micro-flinch / stagger real) |

---

## Checklist de Implementación y QA en `animator3d.ts`

Antes de cerrar cualquier cambio de movimiento de personajes o del Arconte:
1. **Cero alocaciones:** Verificar que no haya `new THREE.*`, arrays literales ni objetos temporales creados dentro de `animateRig()` o helpers por frame.
2. **Transiciones sin pop (Inertialization):** Probar cambios bruscos `run -> stop`, `run -> attack -> dodge -> run` y todas las transiciones de `bossAnimKind` del Arconte; ninguna articulación debe saltar de golpe.
3. **Pies anclados:** Verificar en cámara de juego que no haya patinaje visible al caminar, frenar o girar.
4. **Lectura de cadena cinética:** Confirmar en un golpe pesado (Vaelen / Arconte) que caderas y torso giran antes de que el arma barra el arco.
5. **Reacción secundaria:** Confirmar que capas, borlas, pelo o alas siguen moviéndose unos frames después de frenar o terminar un ataque.
6. **Validación:** Ejecutar `npm run build` y comprobar visualmente en navegador (aplicando `solsticio-before-after-evidence` si el cambio visual es notorio).
