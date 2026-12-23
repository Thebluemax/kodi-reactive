# Spec Delta

## ADDED Requirements

### Requirement: Datos de lo que suena y filtros
El estado de reproducción SHALL incluir el género y, si Kodi lo tiene, el MBID como `recording_mbid`. Un listado con un id y un filtro de texto MUST devolver error en lugar de ignorar el texto.

#### Scenario: Id con texto
- **WHEN** se listan canciones con `genreid` y `search`
- **THEN** la tool devuelve un error y no consulta a Kodi

### Requirement: Listados compactos
El servidor SHALL devolver de cada canción solo su identificador y su título, y cada género como `id:nombre`, para que quepan en el contexto del modelo.

#### Scenario: Canciones
- **WHEN** se listan canciones
- **THEN** cada una trae `songid` y `title`, sin ruta de archivo

#### Scenario: Géneros
- **WHEN** se listan géneros de audio o de vídeo
- **THEN** cada uno llega como `id:nombre`
