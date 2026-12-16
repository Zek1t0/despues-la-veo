## Why

El seguimiento de manga, manhwa y manhua necesita capítulos de referencia que puedan marcarse desde la biblioteca. MangaDex agrupa publicaciones por capítulo y representa numeración especial, lo que permite ofrecer una guía sin contar cada traducción como una unidad personal.

## What Changes

- Mantener MangaUpdates para discovery y ofrecer MangaDex como única fuente editorial de capítulos para obras guardadas con un vínculo explícito y verificado.
- Usar Aggregate como inventario y el feed como enriquecimiento acotado. Distinguir publicaciones, agrupaciones conocidas y progreso personal. La cobertura editorial permanece sin acreditar.
- Conservar identidad y marcas por agrupación, con tratamiento conservador de cambios de representante, divisiones, fusiones y desapariciones.
- Adaptar V4 a capítulos y reutilizar el motor compartido de navegación, marcado, rangos, posición manual y descarga explícita.
- Demostrar el encaje en SQLite v10 sin migración. Exportar Backup v13 con restauración mixta y lectura histórica v1–v12.
- Mantener TEST determinista y acceso remoto solo en desarrollo por plataforma validada. Quedan fuera los proxies, arte remoto, páginas de lectura, emparejamiento por título, reconciliación entre proveedores y rediseño.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- **editorial-unit-inventory** incorpora vinculación MangaDex, agrupaciones, continuidad e inventario remoto acotado.
- **granular-episodic-tracking** incorpora Capítulos en V4 y operaciones sobre agrupaciones locales.
- **library-backup-integrity** incorpora Backup v13 y restauración durable de capítulos junto con episodios.

## Impact

Adaptador MangaDex, referencias explícitas en biblioteca, inventario granular, UI compartida y lectores y escritor de backups. Los principales riesgos para datos existentes son confundir publicaciones con agrupaciones, resolver marcas sobre otro capítulo y perder compatibilidad de lectura al volver a un binario anterior. El diseño exige prueba mixta en almacenamiento descartable y contempla reversión mediante copia previa a la primera escritura. Los gates de producción permanecen cerrados y se conservan los pendientes de permisos y Android release del change de anime.
