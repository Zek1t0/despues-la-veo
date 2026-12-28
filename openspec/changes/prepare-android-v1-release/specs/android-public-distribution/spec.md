## Purpose

Permitir instalar y actualizar DespuésLaVeo desde GitHub Releases con un APK verificable, un alcance de proveedores documentado y un procedimiento de recuperación de la biblioteca.

## ADDED Requirements

### Requirement: APK público verificable

La distribución MUST ofrecer un APK release firmado con identidad estable, versión visible, código de versión incremental y SHA-256 publicado junto con instrucciones de instalación y actualización. El tag y la publicación MUST requerir aprobación final explícita del commit y del artefacto aceptados.

#### Scenario: Aprobación pendiente

- **WHEN** el candidato está aceptado y falta la aprobación final de distribución
- **THEN** el tag y el Release permanecen sin crear.

### Requirement: Operación productiva y credenciales

El APK MUST usar la credencial TMDB ingresada por el usuario cuando la integración esté disponible y MUST mantenerla fuera del paquete, logs y backups. El APK MUST excluir herramientas y fixtures de desarrollo y dejar inaccesibles sus rutas directas. La biblioteca local MUST funcionar sin credencial y offline.

#### Scenario: Primer arranque offline

- **WHEN** se inicia el APK sin credencial ni conectividad
- **THEN** la biblioteca y la importación local siguen accesibles, y las rutas de desarrollo quedan inaccesibles.

### Requirement: Alcance público de proveedores

La versión pública MUST ofrecer únicamente usos con condiciones aplicables documentadas, incluidas atribución, retención, caché, copias y arte. Kitsu y MangaDex MUST mantener cerrada su consulta remota de producción. La disponibilidad remota de MangaUpdates y la presentación y exportación de datos o arte históricos MUST ajustarse al alcance acreditado. Las guías restauradas admitidas MUST conservar sus identidades y decisiones.

#### Scenario: Uso remoto sin acreditación suficiente

- **WHEN** una persona intenta acceder desde la interfaz o una ruta directa a un proveedor cuyo uso remoto queda fuera del alcance publicado
- **THEN** el APK no inicia esa consulta y sigue ofreciendo las funciones locales admitidas.

### Requirement: Portabilidad y recuperación

La versión MUST conservar SQLite V11, emitir Backup V14 y admitir los backups V1–V14 según sus reglas vigentes. La documentación MUST explicar el merge, los conflictos, la conservación de copias y las limitaciones para volver a una versión anterior.

#### Scenario: Actualización o restauración

- **WHEN** se actualiza una instalación compatible o se restaura una copia válida
- **THEN** se conservan los datos personales, marcas, fechas y posiciones conforme a las reglas vigentes, con incidencias visibles cuando haya conflictos.
