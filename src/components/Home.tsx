import { PaperAccents } from "./PaperArt";
import { DAILY_END, DAILY_START, dailyPuzzle } from "../core/daily";
import { board, type Game, type State } from "../core/game";
import { monthProgress } from "../core/trophies";
import { openingPattern } from "../core/opening";
import { formatTime } from "../core/time";
import type { Difficulty } from "../core/engine";

const levelName = { EASY: "Лёгкий", MEDIUM: "Средний", HARD: "Сложный" };
const dayDifficulty = { EASY: "Лёгкая", MEDIUM: "Средняя", HARD: "Сложная" };
const savedTitle = { EASY: "Лёгкая партия", MEDIUM: "Средний уровень", HARD: "Сложная партия" };
const months = ["января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const paths = {
  profile: "M5 21v-3a7 5 0 0 1 14 0v3M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  next: "m9 5 7 7-7 7",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  stats: "M5 19v-7m7 7V4m7 15V8",
  cup: "M6 4h12v5a6 6 0 0 1-12 0zM6 6H2q0 6 5 6m11-6h4q0 6-5 6m-5 3v5m-5 0h10",
  calendar: "M4 6h16v15H4zM8 3v5M16 3v5M4 11h16M8 15h2M14 15h2",
  done: "m5 12 4 4 10-10",
};

export function HomeIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "book" && <path fill="var(--home-tint)" d={paths.book} />}
      {name === "cup" && <path fill="#ffca50" d="M6 4h12v5a6 6 0 0 1-12 0Z" />}
      {name === "stats" && <path stroke="#ffbc32" strokeWidth="4" d="M7.5 18v-5m7 5V5m7 13V9" />}
      <path d={paths[name]} />
    </svg>
  );
}

function OpeningSquare() {
  // The lower left box in the first guided puzzle.
  return (
    <span className="opening-square" aria-hidden="true">
      {openingPattern.map(d =>
        <span key={d} className={!d ? "missing" : undefined}>{d || "?"}</span>
      )}
    </span>
  );
}

function BoardPreview({ game }: { game: Game }) {
  return (
    <span className="board-preview" aria-hidden="true">
      {board(game).map((digit, i) =>
        <span key={i} className={game.entries[i] ? "written" : undefined}>{digit || ""}</span>
      )}
    </span>
  );
}

function remaining(game: Game) {
  const n = board(game).filter(d => !d).length;
  if (!n) return "Поле заполнено, есть ошибки";
  const last = n % 10;
  if (last === 1 && n !== 11) return `Осталась ${n} клетка`;
  const few = last >= 2 && last <= 4 && (n < 10 || n > 20);
  return `Осталось ${n} ${few ? "клетки" : "клеток"}`;
}

interface HomeProps {
  state: State;
  today: string;
  disabled: boolean;
  start: (level: Difficulty) => void;
  resume: (g: Game) => void;
  choose: () => void;
  daily: () => void;
  calendar: () => void;
  tutorial: () => void;
  stats: () => void;
  trophies: () => void;
}

export function Home({ state, today, disabled, start, resume, choose,
  daily, calendar, tutorial, stats, trophies }: HomeProps) {
  const { normal } = state;
  const saved = normal && !normal.completed ? normal : null;
  const action = saved ? "Продолжить партию" : normal ? "Следующая задача" : "Начать лёгкую партию";
  const level = normal?.difficulty ?? "EASY";
  const available = today >= DAILY_START && today <= DAILY_END;
  const current = state.daily[today];
  const archived = Object.values(state.daily)
    .filter(g => !g.completed && g.dailyDate! < today)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
  const [, month, day] = today.split("-").map(Number);
  const dayAction = !available ? "Задача на эту дату недоступна"
    : current?.completed ? "Посмотреть решённую задачу дня"
    : current ? "Продолжить задачу дня" : "Играть сегодня";
  const dayLevel = available ? dayDifficulty[current?.difficulty ?? dailyPuzzle(today).difficulty] : null;
  const dayStatus = current?.completed ? "Решено" : current ? "Продолжить"
    : saved ? "Игра сохранится" : null;
  const progress = available ? monthProgress(state.daily, today.slice(0, 7)) : null;

  return (
    <section className="home" aria-label="Главное меню">
      <section className="new-game">
        <div className={saved ? "saved-overview" : "opening"}>
          <label className="home-art" htmlFor="play-puzzle" aria-hidden="true">
            {saved ? <BoardPreview game={saved} /> : <OpeningSquare />}
            <PaperAccents saved={Boolean(saved)} />
          </label>
          <h1>{saved ? savedTitle[level] : normal ? "Ещё одну партию?" : "Начнём с простого?"}</h1>
          <p>{saved
            ? remaining(saved) + (state.settings.showTimer ? " · " + formatTime(saved.activeMs) : "")
            : normal ? levelName[level] + " уровень" : "Подсказки объяснят каждый шаг"}</p>
        </div>
        <button id="play-puzzle" aria-label={action} className={saved ? "primary continue" : "primary"} disabled={disabled}
          onClick={() => saved ? resume(saved) : start(level)}>
          {action}
          <HomeIcon name="arrow" />
        </button>
        <button className="choose-difficulty" disabled={disabled} onClick={choose}>
          {saved ? "Новая игра" : "Выбрать сложность"}
        </button>
      </section>

      <section className="daily-panel" aria-label="Ежедневные задачи">
        <div className="daily-heading">
          <button className="daily-action" onClick={daily} disabled={disabled || !available}
            aria-label={dayAction} aria-describedby="day-stamp daily-summary">
            <time dateTime={today} id="day-stamp" className="day-stamp">
              {day} <small>{months[month - 1]}</small>
            </time>
            <span className="day-info" id="daily-summary">
              <strong>Задача дня</strong>
              <small>{dayLevel ?? "Дата вне календаря"}</small>
              {dayLevel && dayStatus && <small className="day-status">{dayStatus}</small>}
            </span>
            {available && <HomeIcon name={current?.completed ? "done" : "next"} />}
          </button>
          <button className="calendar-link" onClick={calendar} aria-label="Календарь"
            aria-describedby={progress ? "month-goal" : undefined}>
            <HomeIcon name="calendar" />Календарь
            {progress && <small id="month-goal">
              {progress.tier === 3 ? "Золото ✓"
                : ["Бронза", "Серебро", "Золото"][progress.tier] + " " + progress.solved + "/" + progress.target}
            </small>}
          </button>
        </div>
        {archived && (
          <button className="archive-resume" disabled={disabled} onClick={() => resume(archived)}>
            Продолжить за {archived.dailyDate!.split("-").reverse().join(".")}
            <HomeIcon name="next" />
          </button>
        )}
      </section>

      <nav className="home-links" aria-label="Другие разделы">
        <button onClick={tutorial}><HomeIcon name="book" />Как играть</button>
        <button onClick={stats}><HomeIcon name="stats" />Статистика</button>
        <button onClick={trophies}><HomeIcon name="cup" />Трофеи</button>
      </nav>
    </section>
  );
}
