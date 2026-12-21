import java.time.LocalDate;
import java.util.*;

public class Studio {
    enum State { DRAFT, REVIEW, FIX, APPROVED }

    interface Reviewable {
        void submit(String file);
        void reply(int number, State decision, String note);
    }

    static class Revision {
        final String file;
        State state = State.REVIEW;
        String note = "";

        Revision(String file) { this.file = file; }
    }

    static abstract class Work implements Reviewable {
        final int id;
        final String title;
        final LocalDate due;
        final List<Revision> history = new ArrayList<>();

        Work(int id, String title, String due) {
            this.id = id;
            this.title = title;
            this.due = LocalDate.parse(due);
        }

        abstract String checkPoint();

        State state() {
            return history.isEmpty() ? State.DRAFT : history.get(history.size() - 1).state;
        }

        public void submit(String file) {
            if (state() != State.DRAFT && state() != State.FIX)
                throw new IllegalStateException("Submission blocked");
            String path = file.trim();
            if (path.isEmpty() || history.stream().anyMatch(v -> v.file.equals(path)))
                throw new IllegalArgumentException("Use a new file name");
            history.add(new Revision(path));
        }

        public void reply(int number, State decision, String note) {
            if (state() != State.REVIEW || number != history.size())
                throw new IllegalStateException("Stale reply");
            if (decision != State.FIX && decision != State.APPROVED)
                throw new IllegalArgumentException("Unknown decision");
            if (decision == State.FIX && note.trim().isEmpty())
                throw new IllegalArgumentException("Describe the requested change");
            Revision last = history.get(number - 1);
            last.note = note.trim();
            last.state = decision;
        }
    }

    static final class Concept extends Work {
        Concept(int id, String title, String due) { super(id, title, due); }
        String checkPoint() { return "Силуэт"; }
    }

    static final class Illustration extends Work {
        Illustration(int id, String title, String due) { super(id, title, due); }
        String checkPoint() { return "Композиция"; }
    }

    static List<Work> queue(List<Work> works) {
        List<Work> result = new ArrayList<>();
        for (Work w : works)
            if (w.state() != State.APPROVED) result.add(w);
        result.sort(Comparator.comparing((Work w) -> w.due).thenComparingInt(w -> w.id));
        return result;
    }

    static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    static void rejected(Runnable action) {
        try { action.run(); }
        catch (IllegalStateException | IllegalArgumentException e) { return; }
        throw new AssertionError("Expected rejection");
    }

    public static void main(String[] args) {
        LocalDate day = LocalDate.parse(args.length == 0 ? "2026-12-10" : args[0]);
        Work fox = new Concept(101, "Лиса-почтальон", "2026-12-10");
        Work house = new Concept(102, "Дом смотрителя", "2026-12-09");
        Work map = new Illustration(103, "Карта леса", "2026-12-11");
        Work light = new Illustration(104, "Ночной маяк", "2026-12-09");
        Work stamp = new Illustration(105, "Почтовая марка", "2026-12-12");
        fox.submit("101/fox_v01.png");
        rejected(() -> fox.submit("101/fox_v02.png"));
        rejected(() -> fox.reply(1, State.FIX, "  "));
        fox.reply(1, State.FIX, "Перенести сумку на бок, чтобы она не закрывала хвост.");
        rejected(() -> fox.submit("101/fox_v01.png"));
        fox.submit("101/fox_v02.png");
        rejected(() -> fox.reply(1, State.APPROVED, ""));
        fox.reply(2, State.APPROVED, "Сумка и хвост хорошо видны.");
        rejected(() -> fox.submit("101/fox_v03.png"));
        check(fox.history.size() == 2 && fox.history.get(0).state == State.FIX);
        house.submit("102/house_v01.png");
        house.reply(1, State.FIX, "Сделать дверь светлее.");
        map.submit("103/map_v01.png");
        List<Work> tasks = queue(Arrays.asList(stamp, light, fox, map, house));
        check(tasks.equals(Arrays.asList(house, light, map, stamp)));
        check(queue(Collections.singletonList(fox)).isEmpty());
        for (Work w : tasks) {
            System.out.println(w.id + " " + w.due + " " + w.title + " / " + w.state()
                    + " / " + w.checkPoint() + (w.due.isBefore(day) ? " / просрочено" : ""));
        }
        System.out.println("101 " + fox.title + " " + fox.history.get(1).file);
    }
}
