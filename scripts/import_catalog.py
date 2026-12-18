#!/usr/bin/env python3
"""Import the reviewed catalog while retaining all unrelated server data.

Run only after stopping the API. The target catalog must match the backup used
for this review; otherwise the import stops without changing it.
"""
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import sys

TYPES = ('products', 'categories', 'specifications')
BASELINE = {
    'products': '6afa9f963fbab6ff97125f61310a131fbd7e39b5e6636a931a9dd50b854123ef',
    'categories': '72a720c59a09f328164f0a9380f6ce46a1487773f70cc915d1942a307cb749d8',
    'specifications': '077f83fc7e9fcec1b6798248be71c74624dd1ee8db17b46679934bdb6bc9aa3b',
}
REVIEWED = {
    'products': '250d060e4ac3867b6231df69470c48b02186a98dbde0c853db9953c09d47e17d',
    'categories': 'f1b0dbc0f9b13177541a246d45b049e7991e848893e9841d70f0677fe155d180',
    'specifications': '54a786529c9b1a296ac96a1e0f6bcc4294e42036552178df5f46c20e3e7c05b8',
}
COLUMNS = ('id', 'type', 'slug', 'title', 'payload_json', 'published', 'sort_order', 'created_at', 'updated_at')


def digest(rows):
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description='Безопасный перенос проверенного каталога')
    parser.add_argument('target', help='Путь к действующей базе SQLite')
    parser.add_argument('catalog', help='Путь к проверенной копии базы')
    args = parser.parse_args()
    target, catalog = Path(args.target).resolve(), Path(args.catalog).resolve()
    if not target.is_file() or not catalog.is_file() or target == catalog:
        raise ValueError('Укажите два существующих разных файла базы данных.')
    with sqlite3.connect(catalog.as_uri() + '?mode=ro', uri=True) as src, sqlite3.connect(target.as_uri() + '?mode=rw', uri=True, timeout=5) as dst:
        for db in (src, dst):
            cols = tuple(x[1] for x in db.execute('PRAGMA table_info(admin_content)'))
            if cols != COLUMNS:
                raise ValueError('Структура admin_content отличается от проверенной версии.')
            if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError('Одна из баз не прошла проверку целостности.')
        dst.execute('BEGIN IMMEDIATE')
        try:
            incoming = {}
            for typ in TYPES:
                baseline = dst.execute('SELECT * FROM admin_content WHERE type=? ORDER BY id', (typ,)).fetchall()
                if digest(baseline) != BASELINE[typ]:
                    raise ValueError(f'На сервере раздел {typ} отличается от исходного бэкапа. Перенос остановлен для сверки.')
                incoming[typ] = src.execute('SELECT * FROM admin_content WHERE type=? ORDER BY id', (typ,)).fetchall()
                if digest(incoming[typ]) != REVIEWED[typ]:
                    raise ValueError(f'Проверенная копия раздела {typ} изменилась или выбран другой файл.')
            all_rows = [row for typ in TYPES for row in incoming[typ]]
            ids = [row[0] for row in all_rows]
            if len(ids) != len(set(ids)):
                raise ValueError('В переносимой базе повторяются ID.')
            occupied = {row[0] for row in dst.execute("SELECT id FROM admin_content WHERE type NOT IN ('products','categories','specifications')")}
            if occupied.intersection(ids):
                raise ValueError('ID каталога заняты другими серверными записями. Перенос остановлен.')
            if shutil.disk_usage(target.parent).free < target.stat().st_size * 2 + 20_000_000:
                raise ValueError('Недостаточно свободного места для резервной копии и переноса.')
            stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
            backup_path = target.with_name(target.name + '.before-catalog-' + stamp + '.sqlite')
            # SQLite backup cannot run from a connection holding a write transaction.
            # Release the lock, back up, then reacquire and recheck the baseline.
            dst.rollback()
            with sqlite3.connect(str(backup_path)) as backup:
                dst.backup(backup)
            dst.execute('BEGIN IMMEDIATE')
            for typ in TYPES:
                rows = dst.execute('SELECT * FROM admin_content WHERE type=? ORDER BY id', (typ,)).fetchall()
                if digest(rows) != BASELINE[typ]:
                    raise ValueError(f'Данные {typ} изменились во время резервного копирования. Перенос остановлен.')
            occupied = {row[0] for row in dst.execute("SELECT id FROM admin_content WHERE type NOT IN ('products','categories','specifications')")}
            if occupied.intersection(ids):
                raise ValueError('Во время резервного копирования появились конфликтующие ID.')
            dst.execute("DELETE FROM admin_content WHERE type IN ('products','categories','specifications')")
            dst.executemany('INSERT INTO admin_content VALUES (?,?,?,?,?,?,?,?,?)', all_rows)
            errors = dst.execute('PRAGMA integrity_check').fetchone()[0]
            if errors != 'ok':
                raise ValueError('Итоговая база не прошла проверку целостности: ' + errors)
            dst.commit()
            print('Каталог перенесён. Резервная копия:', backup_path)
        except Exception:
            dst.rollback()
            raise


if __name__ == '__main__':
    try:
        main()
    except (OSError, sqlite3.Error, ValueError) as exc:
        print('Перенос не выполнен:', exc, file=sys.stderr)
        sys.exit(1)
