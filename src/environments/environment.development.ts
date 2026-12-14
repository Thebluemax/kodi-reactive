export const environment = {
  production: false,
  serverUrl: 'http://batocera.local',
  serverApiUrl: 'http://localhost',
  socketServer: 'batocera.local',
  socketPort: 9090,
  kodiHttpPort: 8081,
  apiPort: 8008,
  jsonrpcVersion: '2.0',
  // ListenBrainz no envía cabeceras CORS, así que en desarrollo pasa por el
  // mismo proxy local que Kodi (ops/proxy.js), bajo el prefijo /listenbrainz.
  listenBrainzApiUrl: 'http://localhost:8008/listenbrainz/1',
};
