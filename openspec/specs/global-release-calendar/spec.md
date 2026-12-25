# global-release-calendar Specification

## Purpose

Permitir consultar por fecha los lanzamientos editoriales conocidos de la biblioteca local, conservando las diferencias de significado, identidad y cobertura de sus fuentes.

## Requirements

### Requirement: Proyección editorial local de la biblioteca
El calendario MUST permitir consultar un intervalo acotado usando exclusivamente metadata e inventarios editoriales existentes de obras guardadas. MUST incluir todas las obras como elegibles; los estados pendientes y en curso MUST estar seleccionados inicialmente y MUST poder incluirse finalizadas y abandonadas mediante filtros. MUST funcionar offline, sin consultas automáticas ni modificación de datos editoriales o personales. MUST conservar SQLite V10 y Backup V13, y no habilitar gates ni modificar los pendientes de distribución pública de anime o manga.

#### Scenario: Biblioteca mixta offline
- **WHEN** se abre el calendario sin conexión con obras en los cuatro estados y fechas conocidas
- **THEN** aparecen inicialmente pendientes y en curso dentro del intervalo, y los filtros permiten incluir las otras obras sin acceso remoto

#### Scenario: Obra eliminada o fecha corregida
- **WHEN** se elimina una obra o una actualización explícita existente cambia su metadata o inventario
- **THEN** el calendario local refleja la eliminación o la evidencia actualizada sin recrear obras ni modificar decisiones personales

### Requirement: Significado y precisión de fechas editoriales
El calendario MUST distinguir estrenos de obras, emisiones de episodios TMDB y Kitsu y publicaciones de traducciones MangaDex. MUST conservar fechas civiles válidas en su día informado, sin atribuir hora, y convertir únicamente instantes válidos a la zona horaria local. MUST excluir de días concretos fechas desconocidas, inválidas y datos de solo año. MUST NOT inferir periodicidad, lanzamientos, disponibilidad comercial o estrenos originales desde publicaciones de traducciones. Las fechas de finalización editorial quedan como contexto de metadata fuera de los eventos del MVP.

#### Scenario: Fechas civiles e instantes
- **WHEN** una emisión tiene fecha civil y una publicación tiene instante que cruza medianoche al convertir a hora local
- **THEN** la emisión conserva su día y la publicación aparece en el día local correspondiente con su significado de traducción

#### Scenario: Información incompleta
- **WHEN** una obra solo tiene año, fecha inválida, finalización editorial o un episodio sin fecha
- **THEN** esa información no genera un lanzamiento diario ni una fecha inferida

### Requirement: Identidad calificada y publicaciones individuales
El calendario MUST identificar eventos por obra local, fuente calificada, tipo y entidad editorial cuando corresponda. MUST deduplicar observaciones de la misma identidad dentro de una fuente y MUST NOT inferir equivalencias entre fuentes por título, fecha o numeración. Las publicaciones MangaDex MUST conservar su identidad individual y su idioma cuando se conoce. La presentación MUST agrupar publicaciones del mismo capítulo local inequívocamente vinculado, fuente y día local, aplicar el filtro de idioma a las publicaciones individuales antes de agrupar y conservar acceso a la ficha local. MUST excluir asociaciones ambiguas y unidades retiradas del conjunto de eventos por episodio o capítulo.

#### Scenario: Guías y proveedores coincidentes
- **WHEN** dos guías TMDB contienen el mismo episodio por ID externo y Kitsu contiene otro episodio con coincidente numeración y fecha
- **THEN** se muestra una observación TMDB y una Kitsu diferenciadas, sin fusionar identidades ni progreso

#### Scenario: Traducciones del mismo capítulo
- **WHEN** dos publicaciones MangaDex de idiomas diferentes pertenecen al mismo capítulo y día local y otra corresponde a otro día
- **THEN** las primeras comparten grupo visual conservando sus referencias individuales, la tercera permanece separada y el filtro de idioma actualiza los miembros visibles

### Requirement: Vigencia y cobertura explícitas
El calendario MUST distinguir evidencia vigente, retenida, vencida y de vigencia indeterminada de acuerdo con la semántica de cada fuente. MUST mostrar indicadores comprensibles para fechas retenidas, vencidas, de vigencia indeterminada y cuando la cobertura sea parcial o desconocida. MUST NOT presentar dichas fechas como confirmación vigente ni el conjunto local como calendario exhaustivo. MUST recalcular su presentación mediante actualizaciones locales, cambios de día, vencimientos y retorno a la aplicación.

#### Scenario: Fecha retenida o caducada
- **WHEN** una fecha conocida permanece en un snapshot cuya evidencia vence o una observación Kitsu pasa a ser retenida
- **THEN** sigue consultable si conserva identidad válida, con un indicador explícito y sin confirmación de vigencia

#### Scenario: Restauración y datos anteriores
- **WHEN** se restaura un backup que contiene metadata y unidades duraderas pero carece de snapshots editoriales
- **THEN** se muestran estrenos que tengan fechas admisibles en metadata, se informa cobertura reducida y no se derivan emisiones ni publicaciones de descriptores duraderos

### Requirement: Consulta mensual y agenda diaria
El calendario MUST ofrecer cuadrícula mensual, selección de día, agenda diaria y filtros combinables de estado, fuente, tipo de evento e idioma de publicaciones. MUST mostrar los eventos en orden determinista, su obra, fuente, tipo, fecha y vigencia, y permitir abrir la ficha local de cada evento. MUST mantener una presentación accesible, con textos en español, compatible con temas existentes y pantallas web y móviles. MUST distinguir vacío de intervalo, vacío por filtros, error de lectura y cobertura incompleta, con reintento local cuando corresponda.

#### Scenario: Navegación de fecha y filtros
- **WHEN** se cambia de mes, se selecciona un día y se combinan filtros
- **THEN** cuadrícula y agenda reflejan la misma proyección y permiten abrir la ficha local correspondiente

#### Scenario: Lectura sin resultados o fallida
- **WHEN** el intervalo no contiene eventos locales o se produce un error de lectura
- **THEN** se muestra el estado correspondiente sin sugerir fechas inexistentes y el error permite reintentar localmente
