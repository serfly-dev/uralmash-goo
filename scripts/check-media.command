#!/bin/bash
set -eo pipefail
ssh -T -o StrictHostKeyChecking=yes root@5.63.153.146 'cd /opt/uralmash-goo && python3 -' <<'PY'
import os, re, sqlite3, subprocess
from collections import Counter
from pathlib import Path

env = {}
if Path('.env.local').exists():
    for line in Path('.env.local').read_text().splitlines():
        key, _, val = line.partition('=')
        if key.strip() in ('SQLITE_PATH','API_PORT'):
            env[key.strip()] = val.strip().strip("'\x22")
path = Path(env.get('SQLITE_PATH') or 'data/site.sqlite').resolve()
port = int(env.get('API_PORT') or 4000)
db = sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)
print('База', path, 'API', port)
files = dict(db.execute('SELECT filename,size FROM media_files ORDER BY id DESC'))
refs = set()
for payload, in db.execute('SELECT payload_json FROM admin_content'):
    refs.update(re.findall(r'[a-f0-9]{40}\.(?:webp|jpg|png|mp4|webm|pdf)', payload))
folder = Path('uploads')
disk = {p.name:p.stat().st_size for p in folder.iterdir() if p.is_file()} if folder.is_dir() else {}
missing = files.keys() - disk.keys()
bad = [f for f in files if f in disk and disk[f] != files[f]]
print('Записей', len(files), 'нет на диске', len(missing), 'размер отличается', len(bad))
print('Ссылок в контенте',len(refs),'без записи',len(refs-files.keys()),'без файла',len(refs-disk.keys()))
print('Примеры отсутствующих', sorted(missing)[:3])
log = Path('/var/log/nginx/access.log')
errors = Counter()
if log.is_file():
    for line in subprocess.check_output(['tail','-n','20000',str(log)],text=True,errors='replace').splitlines():
        hit = re.search(r'"(?:GET|HEAD) /media/([a-f0-9]{40}\.(?:webp|png|jpg|pdf|mp4|webm))[^"]*" ([45]\d\d)',line)
        if hit: errors[hit.groups()] += 1
print('Ошибки Nginx за последние 20 000 строк',errors.most_common(4) if log.is_file() else 'лог недоступен')
photos = [f for f in files if f in disk and f in refs and f.endswith(('.jpg','.webp','.png'))]
samples = [f for (f,status),n in errors.most_common() if f.endswith(('.jpg','.webp','.png'))][:3]
for f in dict.fromkeys(samples + photos[:1] + photos[-1:]):
    print(f,'БД',f in files,'байт',disk.get(f))
    for url,options in [(f'http://127.0.0.1:{port}',[]),('https://uralmash-goo.ru',['--resolve','uralmash-goo.ru:443:127.0.0.1'])]:
        result = subprocess.run(['curl','--noproxy','*','-sS','--max-time','5','-o','/dev/null','-w','%{http_code} %{content_type} %{size_download}',*options,url+'/media/'+f],capture_output=True,text=True)
        print(url,result.stdout,result.stderr.strip())
PY
