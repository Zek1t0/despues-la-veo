## ADDED Requirements

### Requirement: Restauración editorial Kitsu en Backup v11
Backup v11 MUST transportar identidad episódica Kitsu, descriptores y decisiones durables bajo las reglas vigentes de propietario y merge. El restore MUST resolver la referencia validada de la obra y conservar la separación de Kitsu, TMDB y lista manual. MUST permitir lectura offline de unidades restauradas y revalidar o invalidar la evidencia local afectada, sin fabricar snapshot vigente ni acreditación. MUST preservar el comportamiento histórico de importación y los snapshots de ámbitos ajenos.

#### Scenario: Importación repetida con coincidencias entre proveedores
- **WHEN** un respaldo v11 contiene episodios Kitsu y TMDB con IDs numéricamente iguales y se importa dos veces
- **THEN** las referencias se resuelven por ámbito, las decisiones se conservan según el merge vigente y no aparecen duplicados ni evidencia nueva
