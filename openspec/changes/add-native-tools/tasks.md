# Tasks

## 1. Tools nativas

- [x] 1.1 Definir el puerto `query`/`command`, el validador de argumentos y su spec (tipo, obligatorio, rango, enumerado)
- [x] 1.2 Tools de reproducción (8) con spec de llamadas a Kodi y de «nada reproduciéndose»
- [x] 1.3 Tools de biblioteca (9) con spec de filtros, filtro por id, paginación y recorte de items
- [x] 1.4 Tools de cola (5) con spec, incluido item con varias claves
- [x] 1.5 `NativeToolsRepository` con spec: 22 tools, todas en los grupos por defecto, error de Kodi como `isError`, cancelación

## 2. Combinación y configuración

- [x] 2.1 `CompositeToolsRepository` con spec: unión sin repetidos, enrutado, MCP sin configurar y MCP caído
- [x] 2.2 Proveer el compuesto en `assistant.routes.ts`; MCP opcional en `assistant-config.service.ts`; verificar con specs
- [x] 2.3 Exponer el aviso en la facade y mostrarlo en la página del chat; verificar con specs
- [x] 2.4 Marcar el MCP como opcional en los ajustes y revisar textos y prompt de sistema que lo den por obligatorio

- [x] 2.5 Prompt con `kodi_play` por `artistid`, Ollama sin razonamiento y aviso de respuesta vacía; verificar con specs y contra el modelo real

- [x] 2.6 Temperatura 0,2 en las peticiones a Ollama; verificar con spec

- [x] 2.7 Canciones con solo `songid` y `title` y géneros como `id:nombre`, en la app y en `mcp/`; verificar con tests de ambos y midiendo contra Kodi real

## 3. Verificación

- [x] 3.1 Ejecutar tests, lint y build sin errores
- [ ] 3.2 QA del operador contra Kodi real: sin MCP, con MCP y con MCP caído
