'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..')
process.chdir(root)
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const pkg=require('../package.json'),lock=require('../package-lock.json'),sbom=require('../dependencies.json')
const issues=[],reviewed=[],examples=require('../audit/public-examples.json')
const excluded=f=>/(^|\/)(?:node_modules|\.git|\.vite|coverage|downloads|__pycache__)(\/|$)|^native\/lib(?:\/|$)|^packages\/[^/]+\/dist(?:\/|$)|\.tsbuildinfo$/.test(f)
const blocked=/(?:^|\/)(?:\.env(?:\..*)?|\.git|logs?|secrets\.json|config-exports|diagnostics|Cookies|Login Data|Local Storage|Session Storage|IndexedDB|Cache|\.npmrc\.local)(?:\/|$)|\.(?:db(?:-shm|-wal)?|sqlite3?|log|dmp|pfx|p12|key|pem|jks|bak|crash|tmp|new|pyc)$/i
const personal=[['user-path',/[A-Za-z]:[\\/]+Users[\\/]+(?!Public[\\/]|Default[\\/]|<|user[\\/])[\w.-]+[\\/]+(?:Documents|Desktop|AppData|\.gemini|\.codex)[\\/]+/i],['key-block',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],['provider-token',/\b(?:gh[pousr]_[\w]{32,}|github_pat_[A-Za-z0-9_]{48,}|AKIA[A-Z0-9]{16}|npm_[A-Za-z0-9]{34,}|sk-[A-Za-z0-9_-]{39,})\b/],['credential-literal',/(?:serviceToken|streamKey|accessToken|apiSecret|obsPassword|refreshToken|securityKey|apiKey|authToken)["']?\s*[:=]\s*["'][A-Za-z0-9+_%=./-]{20,}["']/i],['registry-auth',/\/\/registry\.npmjs\.org\/:_authToken\s*=/i]]
function inspect(base,kind){
 const files=[]
 function walk(dir){
   for(const entry of fs.readdirSync(path.join(base,dir),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){
     const rel=(dir?dir+'/':'')+entry.name
     if(kind==='source'&&excluded(rel))continue
     const libraryFolder=entry.isDirectory()&&/^resources\/app\/node_modules\/(?:happy-dom\/(?:lib|src)\/fetch\/cache|node-gyp\/node_modules\/undici\/lib\/web\/(?:cache|cookies))(?:\/|$)/.test(rel)
     const sourceFolder=libraryFolder||/^resources\/app\/node_modules\/(?:happy-dom\/(?:lib|src)\/fetch\/cache|node-gyp\/node_modules\/undici\/lib\/web\/(?:cache|cookies))\/.+\/?[^/]*$/.test(rel)&&/\.(?:js|ts|json)$/.test(rel)
     if(entry.isSymbolicLink()||blocked.test(rel)&&!sourceFolder||(!entry.isFile()&&!entry.isDirectory())){issues.push(kind+' unsafe-file '+rel);continue}
     if(entry.isDirectory()){walk(rel);continue}
     const f=path.join(base,rel)
     if(kind==='source'&&/\.(zip|7z|rar|exe|msi|dll|node|asar)$/i.test(rel))issues.push('unexpected archive '+rel)
     const buf=fs.readFileSync(f)
     if(!buf.subarray(0,512).includes(0)&&buf.length<20*1024*1024){
       const value=buf.toString('utf8')
       for(const [tag,re] of personal)if(re.test(value)){
         if(kind==='win64'&&examples.some(x=>x.file===rel&&x.tag===tag&&x.sha256===hash(buf)))reviewed.push(rel)
         else issues.push(kind+' '+tag+' '+rel)
       }
     }
     files.push([rel,hash(buf)])
   }
 }
 walk('')
 return {count:files.length,sha256:hash(JSON.stringify(files))}
}
if(pkg.private!==true||pkg.version!==lock.version||pkg.version!==sbom.version)issues.push('package identity')
if(!fs.readFileSync('LICENSE').equals(fs.readFileSync('native/LICENSE')))issues.push('AGPL text mismatch')
const digest=hash(fs.readFileSync('package-lock.json'))
if(digest!==sbom.lockSHA256)issues.push('stale inventory')
for(const [k,x] of Object.entries(lock.packages)){
 if(!k||x.link||!k.includes('node_modules/'))continue
 if(!x.resolved?.startsWith('https://registry.npmjs.org/')||!/^sha512-/.test(x.integrity||''))issues.push('unverified '+k)
}
const scan=require('../audit/current.json')
if(!scan.records||scan.lockSHA256!==digest||scan.hits.length||scan.unresolved.length)issues.push('dependency advisories unresolved or stale')
const source=inspect(root,'source')
let windows
if(process.argv[2]){
 const dest=path.resolve(process.argv[2])
 for(const entry of ['ACLiveFrame.exe','LICENSE','LICENSE.electron.txt','LICENSES.chromium.html','NOTICE.md','THIRD-PARTY.txt','resources/app/native/lib/COMPAT-LICENSES.txt','resources/app/packages/preload/dist/exposed.cjs','resources/app/node_modules/sqlite3/build/Release/node_sqlite3.node'])if(!fs.existsSync(path.join(dest,entry)))issues.push('missing '+entry)
 const built=JSON.parse(fs.readFileSync(path.join(dest,'resources/app/package.json')))
 if(built.version!==pkg.version||built.private!==true)issues.push('build identity')
 for(const f of ['LICENSE','NOTICE.md','THIRD-PARTY.txt','PRIVACY.md','SECURITY.md','release-status.json','dependencies.json'])if(!fs.readFileSync(f).equals(fs.readFileSync(path.join(dest,f))))issues.push('stale copy '+f)
 windows=inspect(dest,'win64')
}
const report={version:pkg.version,source,windows,lock:digest,pendingNotices:sbom.pending,reviewed,issues}
console.log(JSON.stringify(report,null,2))
if(issues.length)process.exitCode=1
