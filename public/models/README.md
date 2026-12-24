# Modelos 3D Externos Opcionales (.glb)

Por defecto, Solsticio usa los rigs 3D procedurales articulados de `src/game/models3d.ts` (carga instantánea, 0 KB extra).

Si generas modelos esculpidos y riggeados en formato `.glb` (por ejemplo con **Tripo 3D**, **Meshy** o **Blender/Mixamo**):

1. Copia el archivo `.glb` en esta carpeta (ej. `public/models/vaelen_eclipse.glb` o `public/models/vaelen.glb`).
2. Regístralo en `public/models/manifest.json`:

```json
{
  "heroes": {
    "vaelen": "/models/vaelen.glb",
    "vaelen_eclipse": "/models/vaelen_eclipse.glb"
  }
}
```

3. Nombres recomendados para clips de animación embebidos en el `.glb`:
   - `idle` (respiración / reposo)
   - `run` o `walk` (movimiento)
   - `roll` o `dodge` (esquive)
   - `attack` o `slash` (ataque)

El juego normalizará automáticamente la escala (~1.95 unidades), las sombras y conectará las animaciones al motor en combate y en la vista previa 3D.
