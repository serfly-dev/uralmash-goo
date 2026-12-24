#!/bin/bash
set -eo pipefail
cd "$(dirname "$0")/.."
backup="$HOME/Desktop/work/uralmash-backup.sqlite"
{
cat <<'PY'
import os, sqlite3
from pathlib import Path
from collections import Counter
old = dict(line.split('|') for line in """
PY
sqlite3 -readonly "$backup" "select filename,size from media_files where filename not glob '*[^a-z0-9.]*';"
cat <<'PY'
""".strip().splitlines())
db = sqlite3.connect('file:/opt/uralmash-goo/data/site.sqlite?mode=ro', uri=True)
files = dict(db.execute('select filename,size from media_files'))
missing = {f for f in files if not Path('uploads',f).is_file()}
print('Из старой базы:',len(old),'совпало по имени и размеру:',sum(str(files.get(f))==s for f,s in old.items()))
print('Пропали из старой базы:',len(missing & old.keys()),'вне старой базы:',len(missing - old.keys()))
print('Список пропавших точно совпадает со старой базой:',missing == old.keys(),flush=True)
found = set()
dirs = Counter()
for base in ('/opt','/root','/home','/srv','/var/www','/var/backups','/backup','/backups','/mnt'):
    for path, sub, names in os.walk(base):
        sub[:] = [s for s in sub if s not in ('.git','node_modules')]
        for name in names:
            p = Path(path,name)
            if name in missing and p.is_file() and p.stat().st_size == files[name]:
                found.add(name)
                dirs[path] += 1
            if name.lower().endswith(('.zip','.tar','.tgz','.tar.gz','.tar.zst','.tar.xz','.7z')) and any(word in name.lower() for word in ('ural','backup','upload','media')):
                print('Возможный архив:',p)
print('Найдено копий уникальных файлов:',len(found),dirs.most_common(10))
PY
} | ssh -T -o StrictHostKeyChecking=yes root@5.63.153.146 'cd /opt/uralmash-goo && python3 -'
