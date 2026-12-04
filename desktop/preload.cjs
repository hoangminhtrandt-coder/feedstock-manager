const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('feedstockDesktop', {
  isDesktop: true,
  platform: process.platform,
  sqlite: {
    exec: (sql) => ipcRenderer.invoke('desktop:sqlite:exec', sql),
    run: (sql, params) => ipcRenderer.invoke('desktop:sqlite:run', sql, params),
    getFirst: (sql, params) => ipcRenderer.invoke('desktop:sqlite:getFirst', sql, params),
    getAll: (sql, params) => ipcRenderer.invoke('desktop:sqlite:getAll', sql, params),
  },
  auth: {
    startGoogleSignIn: (firebaseConfig) =>
      ipcRenderer.invoke('desktop:auth:google', firebaseConfig),
  },
  exportPdf: (payload) => ipcRenderer.invoke('desktop:export:pdf', payload),
  exportExcel: (payload) => ipcRenderer.invoke('desktop:export:excel', payload),
});
