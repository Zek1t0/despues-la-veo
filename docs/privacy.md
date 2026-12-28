# Privacidad de DespuésLaVeo

La edición pública Android guarda en el dispositivo tu biblioteca, estados, notas, etiquetas, valoraciones, progreso, fechas, historial y preferencias. La app funciona sin cuenta propia, backend de sincronización ni telemetría de la aplicación. El perfil público mantiene cerradas las consultas y las imágenes remotas de los proveedores. Los enlaces de créditos y soporte abren sitios externos cuando los pulsás.

Las ediciones que habilitan TMDB usan el token que ingresás. En Android se guarda con SecureStore y se envía a TMDB al autenticar solicitudes de esa integración. El token queda fuera de los backups de la app. Una credencial que ya existe puede permanecer en el almacenamiento seguro del dispositivo.

La edición pública desactiva Android Auto Backup y excluye sus datos de las reglas de copia en la nube y de transferencia entre dispositivos de Android. Algunas implementaciones de fabricantes pueden tratar las transferencias de forma diferente. Para llevar tu biblioteca a otro dispositivo, exportá voluntariamente una copia V14 desde Ajustes e importala en el nuevo dispositivo. La credencial de SecureStore también se excluye de las reglas de Android.

Al exportar, se crea un JSON con datos de biblioteca. Puede contener notas, fechas y hábitos personales. Guardalo en un lugar privado. Si elegís una carpeta sincronizada o compartís el archivo, ese servicio o destinatario tendrá acceso a su contenido. La edición pública omite los campos de arte del proveedor. Los backups que guardaste antes conservan el contenido que tenían al exportarse.

Podés borrar registros desde la aplicación o borrar los datos de la app desde Android. Las copias que exportaste se administran aparte. Consultá [recuperación de la biblioteca](recovery.md) antes de borrar datos o cambiar de instalación.

Para consultas de privacidad y soporte, usá el [contacto del proyecto](support.md).
