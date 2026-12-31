import { useEffect, useRef } from "react";
import type { Guide, GuideFrame } from "../core/guidance";

export interface OpenGuide {
  gameId: string;
  guide: Guide;
  index: number;
}

export function GuidePanel({ guide, index, change, apply, close, digitFirst, targetSelected }: {
  guide: Guide;
  index: number;
  change: (index: number) => void;
  apply: () => void;
  close: () => void;
  digitFirst?: boolean;
  targetSelected?: boolean;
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
  const options = frame.inlineOptions;
  const text = guide.technique === "gap" && frame.stage === "reason"
    ? frame.text + (digitFirst ? " Выберите цифру, затем клетку."
      : targetSelected ? " Впишите пропущенную." : " Нажмите на пустую клетку.")
    : frame.text;

  // The right-hand shortcut only reveals. Applying or clearing always
  // requires a different target. Do not route a second tap to a newly
  // positioned button (Back, Reveal or Apply) under the same finger.
  const tap = useRef<{ x: number; y: number; at: number; action: string } | null>(null);
  function guard(e: React.MouseEvent<HTMLElement>) {
    if (!e.detail) return; // keyboard or assistive activation
    const button = (e.target as Element).closest("button");
    if (!button) return;
    const action = button.dataset.action ?? button.className;
    const prev = tap.current;
    const now = performance.now();
    if (prev && action !== prev.action && now - prev.at < 400 &&
        Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 25) {
      e.stopPropagation();
      return;
    }
    tap.current = { x: e.clientX, y: e.clientY, at: now, action };
  }
  const eye = (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
    </svg>
  );
  const arrow = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12h16m-7-7 7 7-7 7"/>
    </svg>
  );
  return (
    <section className="guide-panel" data-technique={guide.technique}
      data-stage={frame.stage} aria-label={`Подсказка к ходу, шаг ${index + 1} из ${last + 1}`} onClickCapture={guard}>
      <p className={text.length > 50 ? "guide-long" : undefined} role="status" aria-live="polite" aria-atomic="true">
        {text}
        {options && (
          <span className="guide-options">
            <span>{reveal ? "Что осталось?" : "Варианты"}</span>
            {options.map(d => frame.blocked.some(item => item.digit === d)
              ? <s aria-label={`${d} исключено`} key={d}>{d}</s>
              : <b key={d}>{d}</b>)}
          </span>
        )}
      </p>
      <span className="guide-position" aria-hidden="true">{index + 1} из {last + 1}</span>
      <button ref={primary} className={reveal ? "guide-primary guide-reveal" : "guide-primary"} aria-label={next}
        data-action={done ? "apply" : reveal ? "reveal" : "advance"}
        onClick={done ? apply : () => change(index + 1)}>
        {done ? mistake ? "Стереть" : `Вписать ${guide.digit}`
          : reveal ? mistake ? next : <>{eye}Ответ</>
          : <>{next}{arrow}</>}
      </button>
      {index ? (
        <button className="guide-back" aria-label="Предыдущий шаг" onClick={() => change(index - 1)}>
          {arrow}Назад
        </button>
      ) : !mistake && (
        <button className="guide-skip" onClick={() => change(last)} aria-label="Показать ответ">
          {eye}Ответ
        </button>
      )}
      <button className="guide-close" aria-label="Закрыть подсказку" onClick={close}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
        Закрыть
      </button>
    </section>
  );
}

export function guideCell(frame: GuideFrame, cell: number, error: boolean, promptTarget = false) {
  const focus = frame.focus.includes(cell);
  const area = frame.area.includes(cell);
  const blocked = frame.blocked.filter(r => r.cell === cell).map(r => r.digit);
  const candidates = frame.candidates?.filter(r => r.cell === cell && !blocked.includes(r.digit)).map(r => r.digit) ?? [];
  const question = promptTarget && (focus || area) && !blocked.length && !candidates.length;
  const classes = [
    area ? "guide-area" : "", focus ? "guide-focus" : "",
    error ? "guide-error" : "", blocked.length && !frame.inlineOptions ? "guide-blocked" : "",
  ].join(" ");
  const description = [
    error ? ", ошибка" : focus ? ", подсказка" : area ? ", выделенная область" : "",
    question ? ", пропущенная цифра" : "",
    candidates.length ? ", варианты " + candidates.join(", ") : "",
    blocked.length ? ", исключены " + blocked.join(", ") : "",
  ].join("");
  const marks = question || (blocked.length && frame.inlineOptions) ? (
    <span className="guide-question" aria-hidden="true">?</span>
  ) : blocked.length || candidates.length ? (
    <span className="guide-marks" aria-hidden="true">
      {candidates.map(d => <i key={d} style={{ gridRow: Math.ceil(d / 3), gridColumn: (d - 1) % 3 + 1 }}>{d}</i>)}
      {blocked.map(d => <s key={d} style={{ gridRow: Math.ceil(d / 3), gridColumn: (d - 1) % 3 + 1 }}>{d}</s>)}
    </span>
  ) : null;
  return { classes, description, marks };
}
