PRAGMA foreign_keys = ON;
CREATE TABLE client (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE
);
CREATE TABLE artist (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE
);
CREATE TABLE artwork (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    client_id INTEGER NOT NULL REFERENCES client(id),
    artist_id INTEGER NOT NULL REFERENCES artist(id),
    due TEXT NOT NULL CHECK (due >= '0001-01-01' AND date(due, '+0 days') IS due)
);
CREATE TABLE revision (
    art_id INTEGER NOT NULL REFERENCES artwork(id),
    seq INTEGER NOT NULL CHECK (seq > 0),
    file TEXT NOT NULL UNIQUE CHECK(length(trim(file)) > 0),
    decision TEXT NOT NULL DEFAULT 'review'
        CHECK (decision IN ('review', 'fix', 'approved')),
    note TEXT NOT NULL DEFAULT '',
    CHECK (decision <> 'fix' OR length(trim(note)) > 0),
    PRIMARY KEY (art_id, seq)
);
CREATE TRIGGER new_revision BEFORE INSERT ON revision
WHEN NEW.seq <> (SELECT coalesce(max(seq),0)+1 FROM revision WHERE art_id=NEW.art_id)
    OR NEW.decision <> 'review'
    OR EXISTS (SELECT 1 FROM revision WHERE art_id=NEW.art_id AND decision <> 'fix')
BEGIN
    SELECT RAISE(ABORT, 'Revision not allowed');
END;
CREATE TRIGGER check_reply BEFORE UPDATE ON revision
WHEN OLD.decision <> 'review' OR NEW.decision = 'review'
    OR OLD.file <> NEW.file OR OLD.seq <> NEW.seq OR OLD.art_id <> NEW.art_id
BEGIN
    SELECT RAISE(ABORT, 'Decision cannot be changed');
END;
CREATE VIEW current_work AS
SELECT a.id, a.title, p.name AS artist, a.due, coalesce(r.seq,0) AS seq,
       coalesce(r.decision,'draft') AS state, coalesce(r.file,'') AS file,
       coalesce(r.note,'') AS note
FROM artwork a JOIN artist p ON p.id=a.artist_id
LEFT JOIN revision r ON r.art_id=a.id AND r.seq=(
    SELECT max(v.seq) FROM revision v WHERE v.art_id=a.id
);
