INSERT INTO client VALUES (1,'Лесная почта'), (2,'Тихая бухта');
INSERT INTO artist VALUES (1,'Лена'), (2,'Илья');
INSERT INTO artwork VALUES
(101,'Лиса-почтальон',1,1,'2026-12-10'),
(102,'Дом смотрителя',2,2,'2026-12-09'),
(103,'Карта леса',1,2,'2026-12-11'),
(104,'Ночной маяк',2,1,'2026-12-09'),
(105,'Почтовая марка',1,1,'2026-12-12');
INSERT INTO revision(art_id,seq,file) VALUES (101,1,'101/fox_v01.png');
UPDATE revision SET decision='fix',note='Перенести сумку на бок, чтобы она не закрывала хвост.'
WHERE art_id=101 AND seq=1;
INSERT INTO revision(art_id,seq,file) VALUES (101,2,'101/fox_v02.png');
UPDATE revision SET decision='approved',note='Сумка и хвост хорошо видны.'
WHERE art_id=101 AND seq=2;
INSERT INTO revision(art_id,seq,file) VALUES (102,1,'102/house_v01.png');
UPDATE revision SET decision='fix',note='Сделать дверь светлее.' WHERE art_id=102;
INSERT INTO revision(art_id,seq,file) VALUES (103,1,'103/map_v01.png');
