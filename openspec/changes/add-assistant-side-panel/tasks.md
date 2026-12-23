# Tasks

## 1. Asistente compartido

- [x] 1.1 Anfitrión perezoso con un único inyector y usarlo desde la ruta; verificar con spec que dos vistas ven la misma conversación
- [x] 1.2 Ajustar el cierre de la sesión MCP para que ocultar o cambiar de vista no cancele el turno; verificar con spec

## 2. Columna

- [x] 2.1 Servicio de estado abierto/cerrado y detección de pantalla ancha, con spec
- [x] 2.2 Columna con `@defer` en `layout/`, oculta sin destruirse; verificar con spec que no se monta hasta abrirla
- [x] 2.3 Icono de chat: columna en ancha, página en estrecha; `/assistant` en ancha abre la columna; con spec
- [x] 2.4 Barra de reproducción visible con la columna y sin solaparse

## 3. Verificación

- [x] 3.1 Tests, lint y build; comprobar que el bundle inicial no crece con los SDK
- [x] 3.2 Revisar en el navegador música, vídeo, ajustes y los cajones laterales con la columna abierta
- [ ] 3.3 QA del operador en escritorio y móvil
