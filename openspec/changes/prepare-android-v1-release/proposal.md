## Why

DespuésLaVeo cuenta con evidencia aprobada de desarrollo, pero todavía requiere un candidato Android firmado, aceptación física y una decisión documentada sobre los usos de proveedores antes de su primera distribución pública. El punto de partida es `main` en `fd4fe12f207058ae48c81df564dd356222e93db9`.

## What Changes

- **R1 — Preparación del candidato.** Definir la compilación reproducible, identidad, versionado y firma. Revisar credenciales, superficies de desarrollo, gates y usos autorizados. Actualizar la documentación pública, incluido el procedimiento de recuperación.
- **R2 — Aceptación Android.** Compilar un candidato trazable y comprobarlo mediante un recorrido físico integrado con datos descartables. Reutilizar las validaciones archivadas y ejecutar aparte la sonda Android MangaDex prescrita.
- **R3 — Distribución.** Consolidar los permisos aplicables y preparar el APK firmado, SHA-256, instrucciones y notas. La creación del tag `v1.0.0` y la publicación en GitHub Releases requieren aprobación final explícita.
- El alcance conserva SQLite V11, Backup V14, la lectura V1–V14 y las integraciones existentes dentro de su alcance autorizado. Quedan fuera las nuevas funcionalidades, rewatch/relectura, Google Play, iOS y Web público.

## Capabilities

### New Capabilities

- `android-public-distribution` — Contrato de instalación, seguridad, recuperación y publicación del APK Android.

### Modified Capabilities

## Impact

- Configuración Expo/Android, proceso de firma, admisión productiva de proveedores y documentación pública. Se conserva la arquitectura local-first.
- Riesgos principales para la biblioteca: colisión con una instalación personal, actualización con firma distinta y restauración de una copia anterior que recupere registros borrados. La aceptación usa almacenamiento descartable y la guía pública explica cómo guardar y recuperar copias compatibles.
