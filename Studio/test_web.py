"""Проверки веб-версии на отдельной временной базе."""
import base64
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import app

class WebTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        folder = Path(temp.name)
        self.enterContext(patch.object(app, 'DB', folder/'sample.db'))
        self.enterContext(patch.object(app, 'ROOT', folder))
        app.init()
        self.db = app.connect(app.DB)
        self.addCleanup(self.db.close)
        self.form = dict(title='Зимняя открытка', client='Лесная почта', artist='Лена',
                         brief='Снежинки', due='2026-12-20')
        self.image = base64.b64encode((Path(__file__).parent/'101/fox_v01.png').read_bytes()).decode()

    def test_existing_data(self):
        rows = app.data(self.db)['orders']
        self.assertEqual([o['id'] for o in rows], [102,104,103,105,101])
        self.assertEqual([v['seq'] for v in rows[-1]['versions']], [2,1])

    def test_create_and_edit(self):
        key = app.save_order(self.db, self.form)
        app.save_order(self.db, dict(self.form,id=key,artist='Юля',client='Издательство'))
        row = next(r for r in app.data(self.db)['orders'] if r['id']==key)
        self.assertEqual((row['artist'],row['client'],row['brief']), ('Юля','Издательство','Снежинки'))

    def test_invalid_order(self):
        with self.assertRaises(ValueError):
            app.save_order(self.db, dict(self.form, due='2026-02-30'))
        self.assertEqual(len(app.data(self.db)['orders']), 5)

    def test_reject_text(self):
        with self.assertRaises(ValueError):
            app.upload(self.db, dict(id=104,seq=0,image='YWJj'))

    def test_upload_and_review(self):
        fields = dict(id=104,seq=0,image=self.image)
        app.upload(self.db,fields)
        with self.assertRaises(ValueError):
            app.upload(self.db,fields)
        app.reply(self.db,104,1,'fix','Правка')
        with self.assertRaises(ValueError):
            app.upload(self.db,fields)
        app.upload(self.db,dict(fields,seq=1))
        app.reply(self.db,104,2,'approved')
        self.assertEqual(len(list((app.ROOT/'104').glob('*.png'))),2)
        order = next(r for r in app.data(self.db)['orders'] if r['id']==104)
        self.assertEqual(order['state'],'approved')
        self.assertEqual(order['versions'][-1]['note'],'Правка')

if __name__=='__main__':
    unittest.main(verbosity=2)
