// gives the check page the Electron and Chromium versions, and a way to open the game
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ych', { info: () => ipcRenderer.invoke('info'), game: () => ipcRenderer.invoke('game') });
