# Proposal

## Why

Kodi conoce lo que el usuario reproduce, pero no ofrece una lectura de sus hábitos de escucha a lo largo del tiempo. Muchos usuarios ya envían sus escuchas a [ListenBrainz](https://listenbrainz.org) (directamente o vía scrobbler). Mostrar su historial y sus estadísticas dentro de la aplicación les da ese contexto sin salir de ella, reutilizando datos que ya existen y son públicos.

## What Changes

- Nueva sección **ListenBrainz**, con su propia entrada en la navegación principal.
- El usuario guarda su **nombre de usuario de ListenBrainz**; se persiste en `localStorage` (mismo patrón que la configuración de Kodi) y se puede cambiar o borrar.
- La sección muestra, para ese usuario:
  - **Historial de escuchas**: feed de escuchas recientes, paginado hacia atrás.
  - **Estadísticas**: top de artistas, top de álbumes (releases), top de grabaciones (recordings) y actividad de escucha, con selector de rango temporal (semana, mes, año, todo).
- Todo el acceso a ListenBrainz es de **solo lectura** contra la API pública (`https://api.listenbrainz.org`) por HTTPS.
- **Nunca** se escribe ni se sube nada: no se usa `submit-listens`, ni ningún endpoint de escritura, ni token de autenticación. El username viaja solo como parte de la ruta de los endpoints públicos.
- Funciona de forma **independiente de la conexión con Kodi**: no pasa por `KodiRpcService` ni por `KodiSocketService`, y no requiere que Kodi esté conectado.
- Estados vacíos y de error claros: sin username configurado, usuario inexistente/privado, o fallo de red.

## Capabilities

### New Capabilities

- `listenbrainz-stats`: ver, para un nombre de usuario de ListenBrainz guardado localmente, su historial de escuchas y sus estadísticas (top de artistas, álbumes y grabaciones, y actividad de escucha) en modo solo lectura sobre la API pública, sin escribir jamás datos.

### Modified Capabilities

<!-- Ninguna: no cambian requisitos de capacidades existentes. -->

## Impact

- **Código nuevo**: dominio DDD `src/app/domains/listenbrainz/` con las cuatro capas (`domain/`, `application/`, `infrastructure/`, `presentation/`).
- **Infraestructura nueva**: un repositorio/cliente HTTP que habla con `api.listenbrainz.org` vía `HttpClient` de Angular. Es la primera salida HTTP del proyecto hacia un servicio externo distinto de Kodi; no reutiliza el andamiaje JSON-RPC.
- **Persistencia**: una clave nueva en `localStorage` para el username de ListenBrainz, expuesta por un servicio con signals (análogo a `KodiConfigService`). Se integra en la página de **Ajustes** existente para editarla.
- **Navegación**: nueva ruta y entrada de menú "ListenBrainz" en el shell (`layout/`).
- **Red / CORS**: peticiones salientes a `https://api.listenbrainz.org`. ListenBrainz no envía cabeceras CORS, así que la base de la API es configurable: en desarrollo pasa por el proxy local `ops/proxy.js`, y en producción por una URL de proxy opcional en Ajustes (vacía = directa). Ver `design.md` D6.
- **Privacidad**: solo se envía el username que el propio usuario introduce. No se transmite ningún otro dato del usuario ni de su biblioteca de Kodi.
- **Sin dependencias nuevas de paquetes** previstas; usa `HttpClient`, signals y componentes standalone ya en uso.
