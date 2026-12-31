import { useEffect, useRef } from "react";
import type { Guide, GuideFrame } from "../core/guidance";

export interface OpenGuide {
  gameId: string;
  guide: Guide;
  index: number;
}

export function GuidePanel({ guide, index, change, apply, close }: {
  guide: Guide;
  index: number;
  change: (index: number) => void;
  apply: () => void;
  close: () => void;
}) {
  const frame = guide.frames[index];
  const last = guide.frames.length - 1;
  const mistake = guide.technique === "error";
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => { primary.current?.focus({ preventScroll: true }); }, []);
  const reveal = index === last - 1;
  const done = index === last;
  const next = done
    ? mistake ? "Стереть ошибку" : "Применить подсказку"
    : reveal ? mistake ? "Как исправить" : "Показать ответ"
    : index ? "Дальше" : "Объяснить";
  return (
    <section className="guide-panel" data-technique={guide.technique}
      data-stage={frame.stage} aria-label="Подсказка к ходу">
      <p role="status" aria-live="polite" aria-atomic="true">
        {frame.inlineExclusions ? frame.text.split(/([1-9])/).map((part, i) =>
          frame.inlineExclusions!.includes(Number(part)) ? <s key={i}>{part}</s> : part
        ) : frame.text}
      </p>
      <button ref={primary} className="guide-primary" aria-label={next}
        onClick={done ? apply : () => change(index + 1)}>
        {done ? mistake ? "Стереть" : "Вписать" : reveal ? mistake ? "Как исправить" : "Ответ" : next}
      </button>
      <button className="guide-close" aria-label="Закрыть подсказку" onClick={close}>×</button>
      {index ? (
        <button className="guide-back" aria-label="Предыдущий шаг" onClick={() => change(index - 1)}>
          <span aria-hidden="true">←</span> Назад
        </button>
      ) : (
        <button className="guide-skip" onClick={mistake ? apply : () => change(last)}
          aria-label={mistake ? "Стереть ошибку" : "Показать ответ"}>
          <span aria-hidden="true">{mistake ? "⌫" : "?"}</span>
          {mistake ? "Стереть" : "Ответ"}
        </button>
      )}
    </section>
  );
}

export function guideCell(frame: GuideFrame, cell: number, error: boolean) {
  const focus = frame.focus.includes(cell);
  const area = frame.area.includes(cell);
  const blocked = frame.blocked.filter(r => r.cell === cell).map(r => r.digit);
  const candidates = frame.candidates?.filter(r => r.cell === cell && !blocked.includes(r.digit)).map(r => r.digit) ?? [];
  const classes = [
    area ? "guide-area" : "", focus ? "guide-focus" : "",
    error ? "guide-error" : "", blocked.length && !frame.inlineExclusions ? "guide-blocked" : "",
  ].join(" ");
  const description = [
    error ? ", ошибка" : focus ? ", подсказка" : area ? ", выделенная область" : "",
    candidates.length ? ", варианты " + candidates.join(", ") : "",
    blocked.length ? ", исключены " + blocked.join(", ") : "",
  ].join("");
  const marks = blocked.length && frame.inlineExclusions ? (
    <span className="guide-question" aria-hidden="true">?</span>
  ) : blocked.length || candidates.length ? (
    <span className="guide-marks" aria-hidden="true">
      {candidates.map(d => <i key={d} style={{ gridRow: Math.ceil(d / 3), gridColumn: (d - 1) % 3 + 1 }}>{d}</i>)}
      {blocked.map(d => <s key={d} style={{ gridRow: Math.ceil(d / 3), gridColumn: (d - 1) % 3 + 1 }}>{d}</s>)}
    </span>
  ) : null;
  return { classes, description, marks };
}
