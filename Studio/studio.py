"""Журнал заказов. Работа без параметров не изменяет файлы."""
from datetime import date
from pathlib import Path
import argparse
import sqlite3

ROOT = Path(__file__).resolve().parent
LABEL = {'draft': 'в работе', 'review': 'на проверке',
         'fix': 'нужны правки', 'approved': 'согласовано'}


def connect(path=':memory:'):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='artwork'").fetchone():
        for name in ('schema.sql', 'demo.sql'):
            db.executescript((ROOT / name).read_text(encoding='utf-8'))
    return db


def submit(db, art, file):
    with db:
        state = db.execute('SELECT seq,state FROM current_work WHERE id=?',
                           (art,)).fetchone()
        if not state or state['state'] not in ('draft', 'fix'):
            raise ValueError('Нельзя добавить версию')
        db.execute('INSERT INTO revision(art_id,seq,file) VALUES (?,?,?)',
                   (art, state['seq'] + 1, file.strip()))


def reply(db, art, seq, result, note=''):
    if result not in ('fix', 'approved') or (result == 'fix' and not note.strip()):
        raise ValueError('Для правок нужен комментарий и допустимое решение')
    with db:
        change = db.execute("UPDATE revision SET decision=?,note=? "
                            "WHERE art_id=? AND seq=? AND decision='review'",
                            (result, note.strip(), art, seq))
        if change.rowcount != 1:
            raise ValueError('Нет такой версии на проверке')


def queue(rows, day):
    tasks = []
    for row in rows:
        if row['state'] != 'approved':
            due = date.fromisoformat(row['due'])
            tasks.append((due, row['id'], due < day))
    return sorted(tasks)


def show(db, day):
    rows = {r['id']: r for r in db.execute('SELECT * FROM current_work')}
    print('Очередь на', day)
    for due, key, late in queue(rows.values(), day):
        r = rows[key]
        print(key, due, r['title'], '/', r['artist'], '/', LABEL[r['state']],
              '/ просрочено' if late else '', r['note'])
    print('Согласованные файлы')
    for key, r in rows.items():
        if r['state'] == 'approved':
            print(key, r['title'], r['file'])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--db', default=':memory:')
    p.add_argument('--day', type=date.fromisoformat, default=date(2026, 12, 10))
    cmd = p.add_subparsers(dest='action')
    send = cmd.add_parser('submit')
    send.add_argument('art', type=int)
    send.add_argument('file')
    vote = cmd.add_parser('reply')
    vote.add_argument('art', type=int)
    vote.add_argument('seq', type=int)
    vote.add_argument('result', choices=['approved', 'fix'])
    vote.add_argument('note', nargs='?', default='')
    history = cmd.add_parser('history')
    history.add_argument('art', type=int)
    a = p.parse_args()
    db = connect(a.db)
    try:
        if a.action == 'submit':
            submit(db, a.art, a.file)
        elif a.action == 'reply':
            reply(db, a.art, a.seq, a.result, a.note)
        elif a.action == 'history':
            for r in db.execute('SELECT * FROM revision WHERE art_id=? ORDER BY seq',
                                (a.art,)):
                print(r['seq'], r['file'], LABEL[r['decision']], r['note'])
            return
        show(db, a.day)
    except (ValueError, sqlite3.Error) as error:
        p.error(str(error))
    finally:
        db.close()


if __name__ == '__main__':
    main()
