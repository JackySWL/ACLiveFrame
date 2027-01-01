import * as bridge from './index.js';
import {contextBridge} from 'electron';

const isExport = (key: string): key is keyof typeof bridge => Object.hasOwn(bridge, key);

for (const exportsKey in bridge) {
  if (isExport(exportsKey)) {
    contextBridge.exposeInMainWorld(btoa(exportsKey), bridge[exportsKey]);
  }
}

