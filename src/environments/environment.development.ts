export const environment = {
  production: false,
  serverUrl: 'http://batocera.local',
  serverApiUrl: 'http://localhost',
  socketServer: 'batocera.local',
  socketPort: 9090,
  kodiHttpPort: 8081,
  apiPort: 8008,
  jsonrpcVersion: '2.0',
  // La API pública de ListenBrainz envía CORS (ACAO: *), así que se llama
  // directamente, sin proxy.
  listenBrainzApiUrl: 'https://api.listenbrainz.org/1',
};
