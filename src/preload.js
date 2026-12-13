// © Sergio Moral
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('tsl', {
  pickAudio: () => ipcRenderer.invoke('pick-audio'),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  readFile: (p) => ipcRenderer.invoke('read-file', p),
  fileExists: (p) => ipcRenderer.invoke('file-exists', p),
  saveProject: (args) => ipcRenderer.invoke('save-project', args),
  openProject: (p) => ipcRenderer.invoke('open-project', p),
  confirm: (args) => ipcRenderer.invoke('confirm', args),
  appInfo: () => ipcRenderer.invoke('app-info'),
  pathForFile: (file) => webUtils.getPathForFile(file),
});
