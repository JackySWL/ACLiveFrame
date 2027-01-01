// Offline bootstrap for a clean npm ci --ignore-scripts on Windows.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
if(process.platform!=='win32'||process.arch!=='x64')throw Error('This offline runtime is Windows x64 only')
function unpack(file,sha,to){
 const archive=path.resolve(process.argv[2]||'downloads',file)
 const hash=crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex')
 if(hash!==sha)throw Error('SHA-256 mismatch '+file)
 const dir=path.join(root,'node_modules',to)
 fs.mkdirSync(dir,{recursive:true})
 execFileSync('tar.exe',['-xf',archive,'-C',dir],{windowsHide:true})
}
unpack('sqlite3-v6.0.1-napi-v6-win32-x64.tar.gz','e0bbbb6e43b45378e6d6e2c5cc096e61e4c8932dbc2d2c9c08b8e3aaa80c9adf','sqlite3')
unpack('electron-v45.8.2-win32-x64.zip','995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3','electron/dist')
fs.writeFileSync(path.join(root,'node_modules/electron/path.txt'),'electron.exe')
console.log('SQLite',require('sqlite3').VERSION, 'Electron',require('electron'))
