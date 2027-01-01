const fs=require('fs'),p=require('path'),lab=process.env.LAB,base=p.join(lab,'probe'),run=process.argv[2]
const samples=[]
for(let i=0;i<Number(process.argv[3]||4);i++){
 const result=require('node:child_process').spawnSync(p.join(base,'ACLiveFrame.exe'),['--aclive-self-check'],{env:{...process.env,ACL_T0:String(Date.now()),ACL_LONG:i===1||i===3?'1':'0'},windowsHide:true,timeout:71000,encoding:'utf8'})
 const s=result.stdout.match(/^RESULT (.+)/m)
 if(!s||result.status!==0){console.log('failed',result.status,result.error?.message,result.stdout.slice(-520),result.stderr.slice(-160));process.exit(1)}
 let m=JSON.parse(s[1]),root=p.join(base,'resources/app/packages/renderer/dist/assets')
 m.scriptBytes=m.resources.filter(x=>x.endsWith('.js')&&fs.existsSync(p.join(root,x))).reduce((n,x)=>n+fs.statSync(p.join(root,x)).size,0)
 samples.push(m);console.log({...m,resources:m.resources.length})
 fs.writeFileSync(p.join(lab,run+'.json'),JSON.stringify(samples,null,2))
}