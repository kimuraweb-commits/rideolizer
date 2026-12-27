const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
});

contextBridge.exposeInMainWorld('velonizerDesktop', {
  submitSshPassword: (password) => ipcRenderer.send('desktop-ssh-password', password),
  cancelSshPrompt: () => ipcRenderer.send('desktop-ssh-cancel'),
});
