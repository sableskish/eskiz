"""Локальная веб-версия журнала. Внешние библиотеки не требуются."""
import base64
import json
import os
import re
import sqlite3
import sys
import threading
import webbrowser
from contextlib import closing
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from studio import ROOT, connect, reply, submit

DB = ROOT / 'studio.db'
TYPES = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
         '.svg':'image/svg+xml', '.css':'text/css; charset=utf-8',
         '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp'}
WEB = {'index.html','style.css','app.js','icons.svg','light.png','stamp.png','logo.svg'}
lock = threading.Lock()


def init():
    with closing(connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS brief (art_id INTEGER PRIMARY KEY "
                   "REFERENCES artwork(id), text TEXT NOT NULL)")


def data(db):
    rows = [dict(row) for row in db.execute("""
        SELECT w.*,c.name client, coalesce(b.text,'') brief
        FROM current_work w JOIN artwork a ON a.id=w.id
        JOIN client c ON a.client_id=c.id LEFT JOIN brief b ON b.art_id=w.id
        ORDER BY w.state='approved', w.due, w.id
    """)]
    by_id = {row['id']:row for row in rows}
    for row in rows:
        row['versions'] = []
    for v in db.execute('SELECT * FROM revision ORDER BY seq DESC'):
        by_id[v['art_id']]['versions'].append(dict(v))
    return {'orders':rows, 'artists':[r[0] for r in db.execute("SELECT name FROM artist")],
            'clients':[r[0] for r in db.execute("SELECT name FROM client")], 'today':date.today().isoformat()}


def save_order(db, fields):
    def get(key, limit=60, needed=True):
        s = fields.get(key,'').strip()
        if (needed and not s) or len(s)>limit:
            raise ValueError('Проверьте заполнение полей.')
        return s
    due = date.fromisoformat(get('due')).isoformat()
    title, brief = get('title',90), get('brief',2000,False)
    with db:
        def entity(table):
            name = get(table)
            for row in db.execute('SELECT id, name FROM '+table):
                if name.casefold()==row['name'].casefold():
                    return row['id']
            return db.execute('INSERT INTO '+table+'(name) VALUES (?)',(name,)).lastrowid
        values = (title,entity('client'),entity('artist'),due)
        if fields.get('id'):
            key=int(fields['id'])
            if db.execute('UPDATE artwork SET title=?,client_id=?,artist_id=?,due=? WHERE id=?',
                          (*values,key)).rowcount!=1:
                raise ValueError('Заказ не найден.')
        else:
            key=db.execute('INSERT INTO artwork(title,client_id,artist_id,due) VALUES (?,?,?,?)',values).lastrowid
        db.execute('INSERT OR REPLACE INTO brief VALUES (?,?)',(key,brief))
    return key


def upload(db,fields):
    key = int(fields['id'])
    picture = base64.b64decode(fields['image'],validate=True)
    if not 0<len(picture)<=8*1024*1024:
        raise ValueError('Выберите изображение размером до 8 МБ.')
    if picture.startswith(b'\x89PNG\r\n\x1a\n'):
        ext='png'
    elif picture.startswith(b'\xff\xd8\xff'):
        ext='jpg'
    elif picture.startswith(b'RIFF') and picture[8:12]==b'WEBP':
        ext='webp'
    else:
        raise ValueError('Поддерживаются PNG, JPG и WebP.')
    row=db.execute('SELECT seq,state FROM current_work WHERE id=?',(key,)).fetchone()
    if not row or row['state'] not in ('draft','fix') or row['seq']!=int(fields['seq']):
        raise ValueError('Заказ уже изменился. Обновите страницу.')
    name=f"{key}/v{row['seq']+1:02}_{uuid4().hex[:12]}.{ext}"
    target=ROOT / name
    target.parent.mkdir(exist_ok=True)
    try:
        target.write_bytes(picture)
        submit(db,key,name)
    except Exception:
        target.unlink(missing_ok=True)
        raise
    return key


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, body, kind='application/json; charset=utf-8', code=200):
        if not isinstance(body,bytes):
            body=json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store' if 'json' in kind or 'html' in kind else 'no-cache')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(body)

    def valid(self):
        return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'

    def do_GET(self):
        if not self.valid():
            return self.send({},code=403)
        name=urlsplit(self.path).path[1:] or 'index.html'
        if name=='api/orders':
            with closing(connect(DB)) as db:
                db.execute('BEGIN')
                return self.send(data(db))
        if name in WEB:
            file=ROOT/'web'/name
        elif re.fullmatch(r'[0-9]+/[a-zA-Z0-9_-]+\.(png|jpg|webp)',name):
            file=ROOT/name
        else:
            return self.send({},code=404)
        if not file.is_file():
            return self.send({},code=404)
        self.send(file.read_bytes(), TYPES[file.suffix])

    def do_POST(self):
        if (not self.valid() or self.headers.get('Origin')!='http://'+self.headers.get('Host')
                or self.headers.get_content_type()!='application/json'):
            return self.send({},code=403)
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=12*1024*1024:
                return self.send({'error':'Слишком большой файл.'},code=413)
            fields=json.loads(self.rfile.read(length))
            with lock, closing(connect(DB)) as db:
                if self.path=='/api/order':
                    key=save_order(db,fields)
                elif self.path=='/api/upload':
                    key=upload(db,fields)
                elif self.path=='/api/reply':
                    key=int(fields['id'])
                    note=fields['note'].strip()
                    if len(note)>2000:
                        raise ValueError('Комментарий длиннее 2000 символов.')
                    reply(db,key,int(fields['seq']),fields['decision'],note)
                else:
                    return self.send({},code=404)
                result=data(db)
                result['id']=key
            self.send(result)
        except ValueError as e:
            self.send({'error':str(e)},code=400)
        except (KeyError,TypeError,AttributeError,sqlite3.Error,OSError):
            self.send({'error':'Не удалось сохранить данные. Проверьте поля и доступ к папке.'}, code=400)


if __name__=='__main__':
    init()
    try:
        server=ThreadingHTTPServer(('127.0.0.1',int(os.getenv('STUDIO_PORT','8765'))),Handler)
    except OSError:
        server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    url=f'http://127.0.0.1:{server.server_port}/'
    print('Эскиз  |  Журнал заказов\n'+url+'\nОставьте это окно открытым. Для остановки нажмите Ctrl+C.', flush=True)
    if '--no-browser' not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
