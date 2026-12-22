# Spec Delta

## ADDED Requirements

### Requirement: Periodos en curso
Las tools de estadísticas SHALL admitir `this_week`, `this_month` y `this_year` además de los periodos anteriores y `all_time`.

#### Scenario: Este año
- **WHEN** se pide el top del año en curso
- **THEN** se consulta el rango `this_year`

### Requirement: Respuestas compactas
El servidor SHALL devolver de ListenBrainz solo los campos que el modelo usa, conservando los MBID que piden otras tools y los datos de paginación.

#### Scenario: Historial
- **WHEN** se consultan escuchas
- **THEN** cada una trae canción, artista, `recording_mbid` y `listened_at`

#### Scenario: Playlists
- **WHEN** se listan playlists
- **THEN** cada una trae título, MBID y fecha, junto al total y el desplazamiento
