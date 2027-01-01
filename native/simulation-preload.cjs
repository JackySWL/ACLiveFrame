'use strict'
const {contextBridge,ipcRenderer}=require('electron')
if(process.isMainFrame)contextBridge.exposeInMainWorld('offlineLab',{command:data=>ipcRenderer.invoke('offline-lab',data)})
