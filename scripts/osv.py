"""Read a pre-downloaded OSV npm/all.zip locally, without any network access."""
import hashlib, datetime, sys, json, subprocess, zipfile
from pathlib import Path
root=Path(__file__).resolve().parent.parent
path=Path(sys.argv[1])
lock=json.loads((root/'package-lock.json').read_text(encoding='utf8'))['packages']
inventory={}
for key,item in lock.items():
    if not item.get('resolved','').startswith('https://registry.npmjs.org/'): continue
    ident=(item.get('name') or key.split('node_modules/')[-1],item['version'])
    inventory[ident]=inventory.get(ident,False) or not item.get('dev')
names={k[0] for k in inventory}
latest=''; cases=[]; unresolved=[]
with zipfile.ZipFile(path) as z:
    total=len(z.filelist)
    for f in z.filelist:
        if not f.filename.endswith('.json'):continue
        if f.file_size>24*1024*1024:raise ValueError('record too large')
        o=json.loads(z.read(f))
        if o.get('withdrawn'): continue
        latest=max(latest,o.get('modified',''))
        for target in o.get('affected',[]):
            pkg=target.get('package',{})
            name=pkg.get('name')
            if pkg.get('ecosystem')!='npm' or name not in names:continue
            parts=[]; explicit=target.get('versions',[])
            for r in target.get('ranges',[]):
                if r['type'] not in ('ECOSYSTEM','SEMVER'):continue
                start=''
                for e in r.get('events',[]):
                    if 'introduced' in e:start='*' if e['introduced']=='0' else '>='+e['introduced']
                    elif start:
                        end='<='+e['last_affected'] if 'last_affected' in e else '<'+(e.get('fixed') or e['limit'])
                        parts.append(start+' '+end);start=''
                if start:parts.append(start)
            for (n,v),runtime in inventory.items():
                if n!=name:continue
                if not parts and not explicit:unresolved.append([n,v,o['id']]);continue
                cases.append(dict(id=o['id'],name=n,version=v,scope='runtime' if runtime else 'dev',aliases=o.get('aliases',[]),
                    ranges=parts,explicit=v in explicit,severity=(o.get('database_specific') or {}).get('severity','unspecified')))
js="""const s=require('semver'),input=JSON.parse(require('fs').readFileSync(0,'utf8'))
for(const x of input){if(x.ranges.some(r=>!s.validRange(r)))x.invalid=true
x.match=x.explicit||x.ranges.some(r=>s.satisfies(x.version,r))}
console.log(JSON.stringify(input.filter(x=>x.match||x.invalid)))"""
matches=json.loads(subprocess.check_output(['node','-e',js],cwd=root,input=json.dumps(cases).encode()))
report={'lockSHA256':hashlib.sha256((root/'package-lock.json').read_bytes()).hexdigest(),'scope':'npm lock registry packages only','records':total,'maxModified':latest,
    'sha256':hashlib.file_digest(path.open('rb'),'sha256').hexdigest(),'nameVersions':len(inventory),'evaluated':len(cases),'unresolved':unresolved,'hits':matches}
Path(sys.argv[2]).write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
print('OSV', total,latest,len(inventory),len(cases),len(matches),'review',len(unresolved))
for m in matches[:30]:print(m['name'],m['version'],m['scope'],m['id'],m['severity'],m.get('invalid',''))
