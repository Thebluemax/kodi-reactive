# Spec Delta

## ADDED Requirements

### Requirement: Listados compactos
El servidor SHALL devolver de cada canción solo su identificador y su título, y cada género como `id:nombre`, para que quepan en el contexto del modelo.

#### Scenario: Canciones
- **WHEN** se listan canciones
- **THEN** cada una trae `songid` y `title`, sin ruta de archivo

#### Scenario: Géneros
- **WHEN** se listan géneros de audio o de vídeo
- **THEN** cada uno llega como `id:nombre`
