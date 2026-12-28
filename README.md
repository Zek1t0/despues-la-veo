<p align="center">
  <img src="assets/branding/icon.png" width="160" alt="Icono de DespuésLaVeo" />
</p>

# DespuésLaVeo

Biblioteca personal para películas, series, anime y manga. Guardá obras, organizalas en colecciones, anotá recomendaciones y registrá estados, posiciones y marcas de episodios o capítulos. Calendario, Historial y Estadísticas usan los datos disponibles en tu biblioteca.

## Por qué hice este proyecto

Una amiga suele recomendarme películas y series, pero muchas veces termino olvidándolas. Hice DespuésLaVeo para guardar esas recomendaciones rápido y encontrarlas después sin buscar entre chats, capturas y pestañas. También quería practicar cómo construir una app útil, desde el diseño para celular hasta la persistencia y la recuperación de datos.

## Qué podés hacer

- Agregar títulos manualmente y organizarlos con estados, etiquetas, notas, valoraciones y colecciones.
- Guardar recomendaciones y vincularlas con obras de tu Biblioteca.
- Llevar una posición manual y marcar episodios o capítulos de forma individual.
- Consultar los estrenos conocidos, el historial y las estadísticas de tu biblioteca.
- Exportar una copia e importarla en otra instalación compatible.

## Stack y arquitectura

La app usa Expo SDK 54, React Native, TypeScript, Expo Router y SQLite mediante `expo-sqlite`. La interfaz usa Ionicons y adapta sus pantallas a las áreas seguras del dispositivo.

- `app/` contiene pantallas y rutas de Expo Router. La navegación principal reúne Biblioteca, Buscar y Actividad.
- `src/core/` y `src/application/` contienen el dominio y los servicios.
- `src/storage/` reúne los repositorios SQLite, las migraciones y la importación y exportación.
- `src/providers/` separa las integraciones externas de la biblioteca local. Las ediciones de desarrollo habilitadas pueden consultar fichas de TMDB con géneros, reparto y disponibilidad. Los títulos guardados conservan referencias y snapshots para su lectura local.

## Android

La primera distribución pública está prevista mediante [GitHub Releases](https://github.com/Zek1t0/despues-la-veo/releases). Descargá el APK firmado de la versión publicada y compará su SHA-256 con el publicado junto al APK antes de abrirlo en Android. Usá una copia de confianza del repositorio. Hacé un backup antes de actualizar y consultá la [guía de recuperación](docs/recovery.md) si ya tenés una instalación con otra firma.

La edición pública funciona con entradas locales y copias compatibles. Las consultas y el arte remoto de TMDB, JustWatch, MangaUpdates, Kitsu y MangaDex quedan deshabilitados en el perfil público mientras se resuelven las condiciones aplicables. Cuando una edición de desarrollo admite TMDB, configurá la credencial desde Ajustes. El token se mantiene fuera del código, las variables públicas y las copias.

## Biblioteca y copias

Ajustes exporta Backup V14 e importa V1–V14. La biblioteca usa SQLite V11. Importar combina datos con la biblioteca local y permite revisar incidencias. Guardá las copias fuera de la app. Pueden contener notas, fechas y otra información privada. El perfil público omite los campos de arte del proveedor al exportar. La posición manual indica dónde quedaste y las marcas son decisiones explícitas por unidad.

Para recuperar tu biblioteca o llevarla a otro dispositivo, usá una exportación voluntaria V14. El perfil público desactiva Android Auto Backup y excluye los datos de la app de sus reglas de transferencia.

- [Privacidad](docs/privacy.md)
- [Créditos y licencias](docs/licenses.md)
- [Soporte](docs/support.md)
- [Copias y recuperación](docs/recovery.md)

## Desarrollo

Usá Node y npm compatibles con Expo SDK 54 e instalá desde el lockfile.

```powershell
npm ci
npm run android
```

Consultá [la preparación del APK Android](docs/android-release.md) para el perfil de distribución y la firma. El [inventario de proveedores](docs/provider-release-scope.md) documenta el alcance, las restricciones y la evidencia pendiente.

Autor: [Duarte Ezequiel (Zekito)](https://github.com/Zek1t0).
