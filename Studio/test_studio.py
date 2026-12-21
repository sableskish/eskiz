from datetime import date
import sqlite3
import unittest
from studio import connect, submit, reply, queue


class Tests(unittest.TestCase):
    def setUp(self):
        self.db = connect()
        self.addCleanup(self.db.close)

    def tasks(self, day=10):
        return queue(self.db.execute('SELECT * FROM current_work ORDER BY id DESC'),
                     date(2026, 12, day))

    def test_order(self):
        self.assertEqual([x[1] for x in self.tasks()], [102, 104, 103, 105])

    def test_today(self):
        self.assertFalse(any(x[2] for x in self.tasks(9)))

    def test_late(self):
        self.assertEqual([x[1] for x in self.tasks() if x[2]], [102, 104])

    def test_empty(self):
        self.assertEqual(queue([], date.today()), [])

    def test_cycle(self):
        submit(self.db, 104, 'a.png')
        reply(self.db, 104, 1, 'fix', 'Светлее')
        submit(self.db, 104, 'b.png')
        reply(self.db, 104, 2, 'approved')
        self.assertNotIn(104, [x[1] for x in self.tasks()])
        self.assertEqual(self.db.execute(
            'SELECT note FROM revision WHERE art_id=104 AND seq=1').fetchone()[0],
            'Светлее')

    def test_wait(self):
        self.assertRaises(ValueError, submit, self.db, 103, 'new.png')

    def test_closed(self):
        self.assertRaises(ValueError, submit, self.db, 101, 'new.png')

    def test_note(self):
        self.assertRaises(ValueError, reply, self.db, 103, 1, 'fix', ' ')

    def test_old_reply(self):
        submit(self.db, 102, 'house2.png')
        self.assertRaises(ValueError, reply, self.db, 102, 1, 'approved')
        reply(self.db, 102, 2, 'approved')

    def test_unknown(self):
        self.assertRaises(ValueError, submit, self.db, 999, 'a.png')

    def test_duplicate(self):
        self.assertRaises(sqlite3.IntegrityError, submit, self.db, 102, '102/house_v01.png')

    def test_skip(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO revision(art_id,seq,file) VALUES (104,3,'c.png')")

    def test_foreign(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO artwork VALUES(200,'X',99,1,'2026-12-12')")

    def test_year_zero(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO artwork VALUES(200,'X',1,1,'0000-01-01')")

    def test_invalid_date(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO artwork VALUES(200,'X',1,1,'2026-02-30')")


if __name__ == '__main__':
    unittest.main(verbosity=2)
