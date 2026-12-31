type Phase = 'modules' | 'platform' | 'storage' | 'content' | 'render';
type Route = 'normal' | 'daily' | 'resume' | 'resume_daily';
declare global {
  interface Window {
    sudokuStartup?: {
      mark(stage: string, detail?: string): void;
      finish(): void;
    };
  }
}

export function bootPhase(phase: Phase) {
  window.sudokuStartup?.mark('phase', phase);
}

let ready = false;
let board = false;
let firstMove = false;

export function requestBoard(route: Route) {
  if (!board) window.sudokuStartup?.mark('request', route);
}

export function bootError(reason: 'load_failed' | 'save_failed') {
  if (!firstMove) window.sudokuStartup?.mark('error', reason);
}

export function savedInput(correct: boolean) {
  if (!window.sudokuStartup || firstMove) return;
  firstMove = true;
  window.sudokuStartup.mark('move', correct ? 'correct' : 'incorrect');
  window.sudokuStartup.finish();
}

function visible(el: Element | null) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 &&
    r.left < innerWidth && r.right > 0 && style.visibility === 'visible' && style.opacity !== '0';
}

function firstTap(event: Event) {
  if (event.isTrusted && event.target instanceof Element &&
      event.target.closest('.board button[data-cell]:not(:disabled)')) {
    window.sudokuStartup?.mark('tap');
    document.removeEventListener('pointerdown', firstTap, true);
  }
}

// Observe the layout after paint, never a hidden or disabled field.
export function observeScreen(screen: 'home' | 'board', restored: boolean, announce: () => void) {
  const monitor = window.sudokuStartup;
  if (board || (screen === 'home' && ready)) return;
  let frame: number;
  let tries = 0;
  function inspect() {
    const onBoard = screen === 'board';
    const target = document.querySelector(onBoard
      ? '.board .cell.entry:not(:disabled)' : '.new-game .primary:not(:disabled)');
    const content = target?.closest('.screen-content');
    if (document.hidden || !visible(target) || (content && !visible(content)) || (onBoard && !visible(document.querySelector('.numpad')))) {
      if (++tries < 90) frame = requestAnimationFrame(inspect);
      return;
    }
    if (!ready) {
      ready = true;
      announce();
      monitor?.mark('ready', screen + (restored ? '_restored' : '_fresh'));
    }
    if (onBoard && !board && monitor) {
      board = true;
      monitor.mark('board');
      document.addEventListener('pointerdown', firstTap, true);
    }
  }
  frame = requestAnimationFrame(() => { frame = requestAnimationFrame(inspect); });
  return () => cancelAnimationFrame(frame);
}
