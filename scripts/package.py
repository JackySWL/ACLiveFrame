"""Local-only release archives. Does not modify an existing release."""
import sys, os, re, zipfile, hashlib, json, subprocess
from pathlib import Path
root=Path(__file__).resolve().parent.parent
mode, target=sys.argv[1],Path(sys.argv[2]).resolve()
if mode not in ('source','portable'):raise ValueError(mode)
source=mode=='source'
base=root if source else Path(sys.argv[3]).resolve()
if target.is_relative_to(base) or target.exists():raise ValueError('Choose an unused output outside the input directory')
report=json.loads(subprocess.check_output(['node',str(root/'scripts/audit.cjs')]+([] if source else [str(base)]),cwd=root))
ver=report['version']
ignored=re.compile(r'(^|/)(?:node_modules|\.git|\.vite|coverage|downloads|__pycache__)(/|$)|^native/lib(?:/|$)|^packages/[^/]+/dist(?:/|$)|\.tsbuildinfo$')
files=[]
for d,dirs,names in os.walk(base):
    rel=lambda name:(Path(d)/name).relative_to(base).as_posix()
    dirs[:]=sorted(n for n in dirs if not(source and ignored.search(rel(n))))
    for name in sorted(names):
        f=rel(name)
        if not(source and ignored.search(f)):files.append(f)
if len(files)!=report['source' if source else 'windows']['count']:raise RuntimeError('input inventory changed')
def digest(s):return hashlib.file_digest(s,'sha256').hexdigest()
def filehash(p):
    with open(p,'rb') as f:return digest(f)
target.parent.mkdir(exist_ok=True,parents=True)
with zipfile.ZipFile(target,'x',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
    for f in sorted(files):z.write(base/f,f)
with zipfile.ZipFile(target) as z:
    if sorted(z.namelist())!=sorted(files):raise ValueError('archive list mismatch')
    for f in files:
        with z.open(f) as a:
            if digest(a)!=filehash(base/f):raise ValueError('archive mismatch '+f)
print(ver,len(files),target.name,filehash(target))
target.with_suffix(target.suffix+'.sha256').write_text(filehash(target)+'  '+target.name+'\n',encoding='ascii')
