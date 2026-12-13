// Pantalla de vídeo e imágenes — © Sergio Moral
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('screenApi', {
  onCmd: (fn) => ipcRenderer.on('screen-cmd', (_e, c) => fn(c)),
  ended: (id) => ipcRenderer.send('screen-ended', id),
  state: (s) => ipcRenderer.send('screen-state', s),
});
