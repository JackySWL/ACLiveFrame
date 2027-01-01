'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.resolve(__dirname,'..')
const exe=path.resolve(process.argv[2]||'../ACLiveFrame-Phase6-R1-Internal-Win64/ACLiveFrame.exe')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'acl-self-check-'))
const fixtures=path.join(root,'tests/v1/public')
fs.copyFileSync(path.join(fixtures,'applets/vote/index.vue'),path.join(temp,'native-v1-vote.vue'))
console.log('Temporary captures:',temp)
const child=require('node:child_process').spawnSync(exe,['--aclive-self-check'],{windowsHide:true,stdio:'inherit',timeout:210000,env:{...process.env,TEMP:temp,TMP:temp,APPDATA:temp,LOCALAPPDATA:temp,ACL_SCREENSHOT:temp,ACL_FIXTURES:fixtures}})
if(child.error)throw child.error
process.exitCode=child.status??1
