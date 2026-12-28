# Copias y recuperación en Android

Antes de actualizar, exportá la biblioteca desde Ajustes. Guardá una copia fechada fuera de la carpeta de la app y confirmá que puedas leer el archivo. La versión actual usa SQLite V11, exporta Backup V14 e importa V1–V14. Conservar una copia previa permite recuperar con una versión compatible en otro entorno si fuera necesario.

Para cambiar de dispositivo, usá la exportación voluntaria. La edición pública desactiva las copias automáticas de Android y excluye los datos de la app en sus reglas de transferencia.

Importar combina la copia con la biblioteca local. Revisá las incidencias y conflictos en Ajustes. Los elementos ausentes de una copia no se borran al importarla. Una copia anterior puede recuperar títulos o relaciones borrados. Las posiciones manuales conservan sus reglas de conflicto y no generan nuevas marcas. El token TMDB se administra aparte.

Si Android indica que existe otra instalación con el mismo paquete y una firma distinta, mantené esa instalación hasta tener una exportación verificada. Probá la restauración en un dispositivo o perfil separado. Desinstalar puede borrar la biblioteca de esa instalación. La app no ofrece downgrade de SQLite ni conversión silenciosa entre formatos.
