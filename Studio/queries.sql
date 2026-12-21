SELECT id, title, artist, due, state, due < '2026-12-10' AS overdue
FROM current_work WHERE state <> 'approved' ORDER BY due, id;

SELECT art_id, seq, file, decision, note FROM revision WHERE art_id = 101 ORDER BY seq;

SELECT id, title, file FROM current_work WHERE state = 'approved';
