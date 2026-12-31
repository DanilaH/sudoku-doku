import { WinMark } from "./components/PaperArt";
import { completion, conflictText, instruction, type Completion } from "./components/playFeedback";
import { bootError, bootPhase, observeScreen, requestBoard, savedInput } from "./startup";
import {version as appVersion} from '../package.json';
import { useEffect, useRef, useState, type ReactNode } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { puzzles } from "./core/bank";
import {
  levels,
  units,
  digits,
  type Difficulty,
} from "./core/engine";
import {
  initialState,
  newGame,
  chooseCell,
  chooseDigit,
  digitComplete,
  erase,
  travel,
  board,
  errors,
  conflicts,
  withGame,
  nextPuzzle,
  repeatPuzzle,
  type Game,
  type State,
} from "./core/game";
import { ActiveClock } from "./core/time";
import { adEligibility, impression } from "./core/ads";
import { SaveQueue } from "./platform/storage";
import {
  event,
  keepAwake,
  nativeLifecycle,
} from "./platform";
import { Native, isAndroid, playHaptic } from "./platform/native";
import { DAILY_START, DAILY_END, nextDaily, openDaily } from "./core/daily";
import { playSound, stopSound } from "./platform/sound";
import { Trophies } from "./components/Trophies";
import { monthProgress } from "./core/trophies";
import { Calendar, Tutorial } from "./components/Extras";
import { bankProgress } from "./core/progress";
import { Statistics } from "./components/Statistics";
import { useToday, useTouchUI } from "./components/useDevice";
import {platform} from './platform/adapter';
import {ProfileStorage,fetchProfile,pushProfile} from './platform/accounts';
import {mergeProfiles} from './core/profile';
import {Profile} from './components/Profile';
import { guidance, type Guide } from "./core/guidance";
import { offerOpening, openingBox, openingCell } from "./core/opening";
import { practiceSize } from "./core/curriculum";
import { PracticeProgress, usePracticeCue } from "./components/Practice";
import { applyGuide, eraseMistake } from "./core/applyGuide";
import { followUp, manualEntry, readFrame, resumeFrame } from "./core/help";
import { GameTimer } from "./components/GameTimer";
import { useBanner } from "./components/useBanner";
import { Foreground, type Blocker } from "./platform/foreground";
import { catalogue, gameInfo, MilestoneDelivery, stage, trackAttempt, trackMove, type Origin } from "./core/milestones";
import { guideEvent } from "./guideEvents";
import { GuidePanel, guideCell, type OpenGuide } from "./components/GuidePanel";
import { Home, HomeIcon } from "./components/Home";
import "./style.css";
import "./home.css";
import "./play.css";
import "./guide.css";
function releaseKey(e: React.PointerEvent<HTMLButtonElement>) {
  delete e.currentTarget.dataset.down;
}
const labels: Record<Difficulty, string> = {
  EASY: "Лёгкий",
  MEDIUM: "Средний",
  HARD: "Сложный",
};
type Page =
  | "home"
  | "play"
  | "settings"
  | "profile"
  | "stats"
  | "privacy"
  | "daily"
  | "tutorial"
  | "trophies";
type Modal =
  | { kind: "difficulty" }
  | { kind: "new"; level: Difficulty; replay: boolean }
  | null;
function Glyph({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    back: <path d="m14 5-7 7 7 7" />,
    pause: (
      <>
        <path d="M9 5v14M15 5v14" />
      </>
    ),
    undo: (
      <>
        <path d="m8 4-4 4 4 4" />
        <path d="M4 8h9a6 6 0 0 1 0 12" />
      </>
    ),
    redo: (
      <>
        <path d="m16 4 4 4-4 4" />
        <path d="M20 8h-9a6 6 0 0 0 0 12" />
      </>
    ),
    erase: (
      <>
        <path d="m4 13 9-9 7 7-9 9H8zM10 7l7 7M11 20h10" />
      </>
    ),
    note: (
      <>
        <path d="m5 16 11-11 3 3L8 19l-4 1zM13 8l3 3" />
      </>
    ),
    hint: (
      <>
        <path d="M8 14a6 6 0 1 1 8 0l-1 3H9zM9 20h6" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m9 3 6 0 1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
export default function Doku() {
  const today = useToday(), touchUI = useTouchUI() || isAndroid();
  const [state, setState] = useState<State>(initialState),
    sref = useRef(state),
    queue = useRef<SaveQueue | null>(null);
  const [loaded, setLoaded] = useState(false),
    [failure, setFailure] = useState(""),
    [bootFailure, setBootFailure] = useState(false),
    [saving, setSaving] = useState(false);
  const profileStore=useRef<ProfileStorage|null>(null);
  const [profileBusy,setProfileBusy]=useState(false),[syncMessage,setSyncMessage]=useState(''),[accountId,setAccountId]=useState<string|null>(null);
  const profileLock=useRef(false);
  const [calendarMonth, setCalendarMonth] = useState<string | undefined>();
  const [page, setPage] = useState<Page>("home"),
    [modal, setModal] = useState<Modal>(null),
    [paused, setPaused] = useState(false),
    [external, setExternal] = useState(document.hidden || !document.hasFocus()),
    [adBusy, setAdBusy] = useState(false);
  const [foreground] = useState(() => new Foreground());
  const [delivery] = useState(() => new MilestoneDelivery(({ name, event_id, params }) =>
    Native.event({name, params:JSON.stringify({...params,event_id})})));
  const lastSubmitted = useRef<State | null>(null);
  const homeSince = useRef<number | null>(null);
  const wasRunning = useRef(false);
  const openVisit = useRef<string | null>(null);
  const pageRef=useRef(page);pageRef.current=page;
  const clock = useRef(new ActiveClock()),
    clockGame = useRef<string | null>(null),
    lastMono = useRef<number | null>(null),
    transition = useRef(false),
    banner = useRef<HTMLDivElement>(null),
    pending = useRef(0),
    backRef = useRef(() => {}),
    actionRef = useRef<(key: string) => void>(() => {}),
    releaseLock = useRef<() => void>(() => {});
  const lastPlayTap = useRef<{x: number; y: number; at: number} | null>(null);
  // A saved result can be visited many times. Only a win on this screen
  // earns a single interstitial opportunity, never a restored or archived win.
  const freshWin = useRef<string | null>(null);
  const [trace, setTrace] = useState<{ cell: number; erased: number; history: boolean } | null>(null);
  useEffect(() => {
    if (!trace) return;
    const timer = setTimeout(() => setTrace(null), 230);
    return () => clearTimeout(timer);
  }, [trace]);
  const [success, setSuccess] = useState<Completion | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(null), 1300);
    return () => clearTimeout(timer);
  }, [success]);
  const settingsOrigin = useRef<Page>("home"),
    tutorialOrigin = useRef<Page>("home");
  function showSettings() {
    settingsOrigin.current = page;
    setPage("settings");
  }
  function showTutorial() {
    tutorialOrigin.current = page;
    setPage("tutorial");
  }
  const trophyOrigin = useRef<Page>("home");
  function showTrophies() { trophyOrigin.current = page; setPage("trophies"); }
  const game = state.current;
  // Only a fresh start may offer this cue. Restoring a game, undoing a
  // move or resuming a hint must never start the lesson again.
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openGuide, setOpenGuide] = useState<OpenGuide | null>(null);
  useEffect(() => {
    setOpenGuide(null);
    setChecked(false);
    setSuccess(null);
    setTrace(null);
    lastPlayTap.current = null;
    freshWin.current = null;
  }, [game?.id, page]);
  const completed = Boolean(game?.completed);
  useEffect(() => { if (completed && page === "play") window.scrollTo({top:0,behavior:"instant"}); }, [completed,page]);
  const running =
    loaded &&
    page === "play" &&
    Boolean(game) &&
    !completed &&
    !paused &&
    !external &&
    !modal &&
    !adBusy &&
    !failure && !profileBusy;
  const activeGuide = running && openGuide?.gameId === game?.id ? openGuide : null;
  const frame = activeGuide?.guide.frames[activeGuide.index];
  const opening = running && openingId === game?.id && !activeGuide && !checked;
  const coach = usePracticeCue(game, running && !opening && !activeGuide && !checked,
    clock.current, () => gameAction(g => ({ ...g, selected:null }), undefined, "inspect"));
  const cue = coach.cue;
  const retryOpening = useRef<string | null>(null);
  const restored = useRef(false);
  useEffect(() => {
    if (!loaded || bootFailure || modal || failure) return;
    if (page === "home") return observeScreen("home", restored.current, platform.ready);
    if (running) return observeScreen("board", restored.current, platform.ready);
  }, [loaded, bootFailure, page, modal, running, failure, external]);

  useEffect(() => {
    if (!loaded || page !== "home" || failure) { homeSince.current=null; return; }
    if (external || homeSince.current !== null) return;
    homeSince.current=performance.now();
    void event("menu_shown", {variant:!state.normal ? "first" : state.normal.completed ? "won" : "resume"});
  }, [loaded, page, external, failure, state.normal?.id]);

  useEffect(() => {
    if (page === "play") openVisit.current = game?.attempt?.id ?? null;
    if (page !== "home" || !openVisit.current) return;
    const visit = openVisit.current;
    openVisit.current=null;
    const current = sref.current.current;
    if (current?.attempt?.id === visit && !current.attempt.moved && !current.completed) {
      void queue.current!.flush().then(() => event("attempt_exit_empty",gameInfo(current))).catch(() => {});
    }
  }, [page,game?.attempt?.id]);

  function menuAction(action:string) {
    if (pageRef.current === "home") void event("menu_action", {
      action, since_menu_ms:homeSince.current===null ? 0 : Math.round(performance.now()-homeSince.current),
    });
  }

  function persist(candidate: State) {
    const next = delivery.prepare(candidate);
    lastSubmitted.current = next;
    sref.current = next;
    setState(next);
    pending.current++;
    setSaving(true);
    const writer = queue.current!;
    const p = writer.saveLocal(next).then(() => {
      if (writer === queue.current && isAndroid()) delivery.committed(next);
    });
    p.catch(() => {
      if (writer !== queue.current || lastSubmitted.current !== next) return;
      setFailure(
        "Не удалось сохранить партию. Последнее подтверждённое сохранение осталось на устройстве.",
      );
      bootError("save_failed");
      void event("save_failed", { code: "write" });
    }).finally(() => {
      pending.current--;
      setSaving(pending.current > 0);
    });
    return p;
  }
  async function profileAction(action:'connect'|'sync'|'disconnect',background=false) {
    if(profileLock.current||!profileStore.current||!queue.current)return;
    profileLock.current=true;if(!background)setProfileBusy(true);setSyncMessage('');
    try {
      await queue.current.flush();
      let next:State;
      if(action==='disconnect')next=await profileStore.current.disconnect();
      else {
        const account=await platform.accounts.account(action==='connect');
        if(!account)throw Error('Вход не выполнен. Можно продолжать играть без аккаунта.');
        if(action==='sync'&&account.id!==profileStore.current.accountId)throw Error('Аккаунт изменился. Подключите нужный профиль. Текущий прогресс сохранён отдельно.');
        const remote=await fetchProfile(platform.accounts,account.id);
        if(background&&pageRef.current==='play')return;
        setProfileBusy(true);
        await queue.current.flush();
        if(action==='connect')next=await profileStore.current.connect(account.id,remote,account.name);
        else {next=remote?mergeProfiles(sref.current,remote):sref.current;await profileStore.current.write(JSON.stringify(next))}
        // Commit locally before upload: a network failure must not erase a successful merge.
      }
      queue.current=new SaveQueue(profileStore.current);await queue.current.load();
      lastSubmitted.current=null;
      sref.current=next;setState(next);setAccountId(profileStore.current.accountId);
      if(background)setProfileBusy(false);
      if(action!=='disconnect'){
        await pushProfile(platform.accounts,profileStore.current.accountId!,next);
        setSyncMessage('Сохранено в облаке');
      }else setSyncMessage('Гостевой режим. Прогресс аккаунта сохранён отдельно.');
    } catch(e){setSyncMessage(e instanceof Error&&/[А-Яа-яЁё]/.test(e.message)?e.message:'Облако недоступно. Прогресс сохранён на устройстве. Попробуйте ещё раз.')}
    finally {profileLock.current=false;setProfileBusy(false)}
  }
  useEffect(()=>{
    if(!loaded||!accountId||page==='play')return;
    const sync=()=>{if(document.visibilityState==='visible')void profileAction('sync',true)};
    const first=page==='home'?setTimeout(sync,1500):undefined;
    const timer=setInterval(sync,60000);const online=()=>sync();window.addEventListener('online',online);
    return()=>{clearTimeout(first);clearInterval(timer);window.removeEventListener('online',online)};
  },[loaded,accountId,page]);
  function checkBoard() {
    if (!game || !running) return;
    setOpeningId(null);
    coach.dismiss();
    setOpenGuide(null);
    setSuccess(null);
    setChecked(true);
    const wrong = errors(game);
    const first = wrong.includes(game.selected ?? -1) ? game.selected : wrong[0];
    if (first != null) {
      gameAction(g => ({ ...g, selected: first, activeDigit: null, noteMode: false }), undefined, "inspect");
      document.querySelector<HTMLButtonElement>(`[data-cell="${first}"]`)?.focus({preventScroll: true});
    }
  }
  function showGuide(guide: Guide, index: number, requested = false) {
    if (!running || !game) return;
    setChecked(false);
    setSuccess(null);
    setOpenGuide({ gameId: game.id, guide, index });
    const stage = guide.frames[index].stage;
    gameAction(g => readFrame(g, guide, index, requested), saved => {
      if (requested) guideEvent("hint_requested", saved);
      if (stage === "reason") guideEvent("hint_explained", saved);
      if (stage === "answer")
        guideEvent(guide.technique === "error" ? "hint_correction_shown" : "hint_answer_shown", saved);
    }, "inspect");
  }
  function askForHelp() {
    if (!game || !running) return;
    const guide = guidance(game);
    if (!guide) {
      checkBoard();
      void event("hint_unavailable", gameInfo(game));
      return;
    }
    showGuide(guide, resumeFrame(game, guide), true);
  }
  function historyStep(redo = false) {
    gameAction(g => travel(g, redo), undefined, "history");
  }
  function gameAction(fn: (g: Game) => Game, onSaved?: (saved: Game) => void,
    action: "play" | "inspect" | "history" = "play") {
    if (failure || adBusy || foreground.blocked) return;
    const prev = sref.current.current;
    if (!prev) return;
    const timed = { ...prev, activeMs: clock.current.value(performance.now()) };
    const { game: updatedGame, eventName } = followUp(prev, fn(timed));
    let next = trackMove(prev, updatedGame);
    coach.dismiss();
    if (opening && (next.entries !== prev.entries || next.help !== prev.help || next.noteMode ||
        next.inputMode === "digit" || (next.selected !== null && next.selected !== openingCell))) {
      setOpeningId(null);
    }
    if (next === timed && timed.activeMs === prev.activeMs) return;
    const before = prev.completed;
    // A note, including its undo, leaves the proof on the board valid.
    const cell = next.entries === prev.entries ? -1 : next.entries.findIndex((d, i) => d !== prev.entries[i]);
    const changed = cell >= 0;
    const afterCue = changed ? coach.takeCue(prev) : undefined;
    const warning = changed && ((state.settings.conflicts && conflicts(next).includes(cell)) ||
      (state.settings.autoCheck && errors(next).includes(cell)));
    const history = action === "history";
    const move = changed && !warning && !history ? completion(prev, next) : null;
    if (move?.closesGroup && !next.firstGroupDone) next = { ...next, firstGroupDone: true };
    const cleared = changed && !next.entries[cell] && !next.notes[cell];
    // Retry the starter square only on an explicit correction. Undo and
    // resume must not restart the first lesson.
    if (changed) {
      const retry = retryOpening.current === prev.id && cell === openingCell;
      retryOpening.current = !history && (opening || retry) && cell === openingCell &&
        next.entries[cell] && next.entries[cell] !== next.solution[cell] ? prev.id : null;
      if (!history && cleared && !next.noteMode && !next.activeDigit) {
        if (retry && !next.notes.some(Boolean) && next.inputMode !== "digit") {
          next = { ...next, selected:null };
          setOpeningId(next.id);
        } else if (prev.entries[cell] !== prev.solution[cell] &&
            (bad.includes(cell) || activeGuide?.guide.technique === "error") && coach.recover(next)) {
          next = { ...next, selected:null };
        }
      }
    }
    const affected = changed ? cell : history ? next.notes.findIndex((v, i) => v !== prev.notes[i]) : -1;
    setTrace((history && affected >= 0) || cleared
      ? { cell: affected, erased: cleared ? prev.entries[cell] : 0, history } : null);
    if (changed) {
      setOpenGuide(null);
      setChecked(false);
    }
    setSuccess(move);
    const won = next.completed && !before;
    if (won) freshWin.current = next.id;
    if (!external && !adBusy && action !== "inspect") {
      const note = !changed && next.notes !== prev.notes && next.notes.some((v, i) => v !== prev.notes[i]);
      if (state.settings.sound) {
        if (won) playSound("win");
        else if (history) { if (changed || note) playSound("mode"); }
        else if (move?.accent) playSound("group");
        else if (changed) playSound(warning ? "conflict" : next.entries[cell] ? "input" : "erase");
        else if (note) playSound(next.noteMode && next.notes.some((v, i) => v & ~prev.notes[i]) ? "note" : "erase");
        else if (next.noteMode !== prev.noteMode || next.inputMode !== prev.inputMode ||
            next.activeDigit !== prev.activeDigit) playSound("mode");
        else if (next.selected !== prev.selected) playSound("select");
      }
      if (state.settings.haptics && !history && changed && !warning && next.entries[cell]) {
        if (won) playHaptic("win");
        else if (move?.accent) playHaptic("group");
        else if (manualEntry(prev, next)) playHaptic("input");
      }
    }
    // Selection and input preferences are UI state. The next move/checkpoint saves them.
    if (next.entries === prev.entries && next.notes === prev.notes &&
        next.undo === prev.undo && next.redo === prev.redo &&
        next.completed === prev.completed && next.hints === prev.hints && next.help === prev.help) {
      const current = sref.current;
      const updated = {...current, current:next,
        normal:next.dailyDate ? current.normal : next,
        daily:next.dailyDate ? {...current.daily,[next.dailyDate]:next} : current.daily};
      sref.current=updated;setState(updated);
      return;
    }
    void persist(stage(withGame(sref.current, next), prev, next))
      .then(() => {
        const entered = manualEntry(prev, next);
        if (entered) {
          const correct = entered.after === next.solution[entered.cell];
          savedInput(correct);
          if (afterCue) void event("practice_cue_move", { ...gameInfo(next), ...afterCue, correct });
        }
        if (eventName) guideEvent(eventName, next, prev.help?.pending);
        onSaved?.(next);
      })
      .catch(() => {});
  }
  function checkpoint() {
    const g = sref.current.current;
    if (g && !g.completed && clockGame.current === g.id) {
      const ms = clock.current.value(performance.now());
      if (ms !== g.activeMs)
        void persist(withGame(sref.current, { ...g, activeMs: ms })).catch(
          () => {},
        );
    }
  }
  useEffect(() => {
    const update = (source:Blocker, blocked:boolean) => {
      const before=foreground.blocked;
      foreground.set(source,blocked);
      if (!before && foreground.blocked) {
        clock.current.setRunning(false, performance.now());
        checkpoint();
        stopSound();
      } else if (before && !foreground.blocked && wasRunning.current) {
        // Synchronous pause/resume callbacks can share one React render.
        // In that case the "running" effect does not fire a second time.
        clock.current.setRunning(true, performance.now());
      }
      setExternal(foreground.blocked);
    };
    const visibility = () => update("hidden",document.hidden);
    const focus = () => update("focus",!document.hasFocus());
    const pageHide = () => update("page",true);
    const pageShow = () => { visibility(); focus(); update("page",false); };
    pageShow();
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("blur",focus);
    window.addEventListener("focus",focus);
    window.addEventListener("pagehide",pageHide);
    window.addEventListener("pageshow",pageShow);
    const unNative=nativeLifecycle(active => {
      if (active) { focus(); visibility(); }
      update("android",!active);
      if (active) window.dispatchEvent(new Event("doku-native-active"));
    }, () => backRef.current());
    const unYG=platform.listen(() => update("platform",true), () => update("platform",false));
    return () => {
      foreground.cancel();
      transition.current=false;
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("blur",focus);
      window.removeEventListener("focus",focus);
      window.removeEventListener("pagehide",pageHide);
      window.removeEventListener("pageshow",pageShow);
      unNative();
      unYG();
    };
  }, [foreground]);
  useEffect(() => {
    let dead = false;
    async function boot() {
      try {
        // The Web Locks lease lasts until page unload, protecting a save from two active tabs.
        if (!isAndroid() && navigator.locks)
          await new Promise<void>((resolve, reject) => {
            void navigator.locks.request(
              "sudoku-doku-owner",
              { ifAvailable: true },
              async (lock) => {
                if (!lock) {
                  reject(
                    Error(
                      "Игра уже открыта в другой вкладке. Закройте её и обновите эту страницу.",
                    ),
                  );
                  return;
                }
                resolve();
                await new Promise<void>((r) => {
                  releaseLock.current = r;
                });
              },
            );
          });
        bootPhase("platform");
        await platform.init();
        bootPhase("storage");
        profileStore.current=new ProfileStorage(platform.storage());
        queue.current = new SaveQueue(profileStore.current);
        const saved = await queue.current.load();
        if (dead) return;
        setAccountId(profileStore.current.accountId);
        if (saved) {
          restored.current = true;
          if (isAndroid()) delivery.committed(saved);
          sref.current = saved;
          setState(saved);
        }
        bootPhase("content");
        // Full catalogue checks run at build time. newGame validates the chosen board.
        bootPhase("render");
        setLoaded(true);
        void platform.ads.prepare();
      } catch (e) {
        if (!dead) {
          setFailure(
            e instanceof Error && /[А-Яа-яЁё]/.test(e.message)
              ? e.message
              : "Не удалось прочитать сохранение. Данные не удалены. Попробуйте загрузить их снова.",
          );
          bootError("load_failed");
          setBootFailure(true);
        }
      }
    }
    void boot();
    return () => {
      dead = true;
      delivery.dispose();
      releaseLock.current();
    };
  }, []);
  useEffect(() => {
    if (external || adBusy || !state.settings.sound)
      stopSound();
  }, [external, adBusy, state.settings.sound]);
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
    const updateChrome = () =>
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          "content",
          getComputedStyle(document.documentElement)
            .getPropertyValue("--paper")
            .trim(),
        );
    updateChrome();
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", updateChrome);
    return () => media.removeEventListener("change", updateChrome);
  }, [state.settings.theme]);
  useEffect(() => {
    if (game && clockGame.current !== game.id) {
      clockGame.current = game.id;
      clock.current = new ActiveClock(game.activeMs);
    }
    clock.current.setRunning(running, performance.now());
    if (!running && wasRunning.current) {
      if (!failure) checkpoint();
      const g = sref.current.current;
      if (g && !g.completed) {
        const reason = foreground.reason ?? (paused ? "manual" : failure ? "save_failed" :
          page !== "play" ? page : modal ? "dialog" : "interrupted");
        const snapshot = { ...gameInfo(g), filled_count:board(g).filter(Boolean).length, reason };
        void queue.current!.flush().then(() => event("game_checkpoint",snapshot)).catch(() => {});
      }
    }
    wasRunning.current = running;
    platform.gameplay(running);
    void keepAwake(running && state.settings.keepAwake).catch(() => {});
  }, [running, game?.id, state.settings.keepAwake]);
  useEffect(() => {
    if (!running) return;
    const save = setInterval(checkpoint, 5000);
    return () => clearInterval(save);
  }, [running]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "Escape" && !running) return;
      if (modal) {
        if (e.key === "Escape") { e.preventDefault(); setModal(null); }
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      const keys = [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Backspace",
        "Delete",
        "n",
        "N",
        "z",
        "Z",
        "y",
        "Y",
        "Escape",
        ...digits(0x3fe).map(String),
      ];
      if (keys.includes(e.key)) {
        e.preventDefault();
        actionRef.current(e.key);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [running, page, modal]);
  useBanner(banner, running && !activeGuide);
  function back() {
    if (transition.current || adBusy || profileBusy) return;
    if (activeGuide || (checked && running)) {
      setChecked(false);
      setOpenGuide(null);
      return;
    }
    if (modal) {
      setModal(null);
      return;
    }
    if (page === "home") {
      if (isAndroid()) void CapacitorApp.exitApp();
      return;
    }
    if (page === "settings") {
      setPage(settingsOrigin.current);
      return;
    }
    if (page === "tutorial") {
      setPage(tutorialOrigin.current);
      return;
    }
    if (page === "trophies") { setPage(trophyOrigin.current); return; }
    if (page === "privacy") {
      setPage("settings");
      return;
    }
    setPaused(false);
    setPage("home");
  }
  backRef.current = back;
  actionRef.current = (key) => {
    if (key === "Escape") {
      back();
      return;
    }
    if (!running) return;
    const g = sref.current.current!;
    if (/^[1-9]$/.test(key))
      gameAction((g) => chooseDigit(g, Number(key), state.settings.autoNotes));
    else if (key === "Backspace" || key === "Delete") gameAction(eraseSelected);
    else if (key.toLowerCase() === "n")
      gameAction((g) => ({ ...g, noteMode: !g.noteMode }));
    else if (key.toLowerCase() === "z") historyStep();
    else if (key.toLowerCase() === "y") historyStep(true);
    else if (key.startsWith("Arrow")) {
      const c = g.selected ?? (opening ? openingCell : 40),
        r = Math.floor(c / 9),
        col = c % 9;
      const next =
        key === "ArrowUp"
          ? Math.max(0, r - 1) * 9 + col
          : key === "ArrowDown"
            ? Math.min(8, r + 1) * 9 + col
            : key === "ArrowLeft"
              ? r * 9 + Math.max(0, col - 1)
              : r * 9 + Math.min(8, col + 1);
      gameAction((g) => ({ ...g, selected: next }));
      document
        .querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)
        ?.focus();
    }
  };
  function start(level: Difficulty, replay = false, source:Origin = "difficulty") {
    if (failure || profileBusy) return;
    const p =
      nextPuzzle(puzzles, sref.current, level) ??
      (replay ? repeatPuzzle(puzzles, sref.current, level) : null);
    if (!p) {
      setModal({ kind: "new", level, replay: true });
      return;
    }
    const previous = sref.current.normal;
    requestBoard("normal");
    const base = newGame(p, replay);
    const offer = offerOpening(sref.current, base);
    retryOpening.current = null;
    setOpeningId(offer ? base.id : null);
    const g = isAndroid() ? trackAttempt(base, source, offer) : base;
    clock.current = new ActiveClock();
    clockGame.current = g.id;
    void persist(stage(withGame(sref.current, g), null, g, true)).then(() => {
      if (previous && !previous.completed) void event("game_replaced", gameInfo(previous));
    }).catch(() => {});
    setModal(null);
    setPaused(false);
    setPage("play");
  }
  function requestNew(level: Difficulty, source:Origin = "difficulty") {
    menuAction(source);
    if (state.normal && !state.normal.completed) {
      setModal({ kind: "new", level, replay: !nextPuzzle(puzzles, state, level) });
      return;
    }
    start(level, false, source);
  }
  async function leaveResult(target: "home" | "new" | "daily") {
    if (transition.current || failure || !game?.completed) return;
    transition.current = true;
    setAdBusy(true);
    const writer = queue.current!;
    const origin = game;
    const finish = () => {
      transition.current = false;
      setAdBusy(false);
    };
    const committed = async () => {
      try { await writer.flush(); return true; }
      catch {
        setFailure("Не удалось сохранить результат. Повторите сохранение.");
        finish();
        return false;
      }
    };
    if (!await committed()) return;
    const reason = freshWin.current === origin.id
      ? adEligibility(sref.current.ads, sref.current.results.length, Date.now(), performance.now(), lastMono.current)
      : null;
    // Consume before calling the SDK, including when it fails or has no fill.
    freshWin.current = null;
    if (reason) void event("ad_opportunity", {placement:"result",eligible:reason === "eligible",reason});
    if (reason === "eligible" && !foreground.blocked && transition.current) {
      try {
        await platform.ads.show(() => {
          if (!transition.current || writer !== queue.current) return;
          lastMono.current = performance.now();
          void persist({...sref.current, revision:sref.current.revision + 1,
            ads:impression(sref.current.ads,Date.now())}).catch(() => {});
        });
      } catch {
        // An unavailable optional ad is not a failed game save.
        void event("ad_failure",{format:"interstitial",code:"bridge"});
      }
      if (!await committed()) return;
    }
    if (!transition.current) return;
    foreground.whenActive(() => {
      finish();
      const current = sref.current.current;
      if (pageRef.current !== "play" || !current?.completed ||
          current.id !== origin.id || writer !== queue.current) return;
      if (target === "daily" && origin.dailyDate) {
        const next = nextDaily(sref.current, origin.dailyDate, today);
        if (next) daily(next, "next"); else setPage("home");
      } else if (target === "new") start(origin.difficulty, false, "next");
      else setPage("home");
    });
  }
  function resume(g: Game, origin?:Origin) {
    if (failure || profileBusy) return;
    retryOpening.current = null;
    setOpeningId(null);
    if (!g.completed && !origin) requestBoard(g.dailyDate ? "resume_daily" : "resume");
    const fresh = !!g.dailyDate && !sref.current.daily[g.dailyDate];
    clock.current.setRunning(false, performance.now());
    checkpoint();
    const source = origin ?? (g.dailyDate ? "archive" : "resume");
    menuAction(source);
    const latest = sref.current.current?.id === g.id ? sref.current.current : g;
    const current = isAndroid() ? trackAttempt(latest, fresh ? origin ?? "calendar" : "legacy") : latest;
    clock.current = new ActiveClock(current.activeMs);
    clockGame.current = current.id;
    void persist(stage(withGame(sref.current,current),null,current,fresh)).then(() => {
      if (!fresh && !current.completed) void event("game_resumed",
        {...gameInfo(current), ...catalogue(current), resume_source:source});
    }).catch(() => {});
    setPaused(false);
    setPage("play");
  }
  function daily(date:string, origin:Origin="calendar") {
    if (date < DAILY_START || date > DAILY_END || date > today) return;
    setCalendarMonth(date.slice(0, 7));
    const existing = sref.current.daily[date];
    if (!existing?.completed) requestBoard(existing ? "resume_daily" : "daily");
    resume(openDaily(sref.current, date), origin);
  }
  function settings(patch: Partial<State["settings"]>) {
    void persist({
      ...sref.current,
      revision: sref.current.revision + 1,
      settings: { ...sref.current.settings, ...patch },
    }).catch(() => {});
  }
  const b = game ? board(game) : [];
  const selected = game?.selected ?? null;
  const related = completed || selected === null ? [] : units.filter(u => u.includes(selected)).flat();
  const checking = running && checked;
  const wrong = game && (checking || state.settings.autoCheck) ? errors(game) : [];
  const repeats = game && state.settings.conflicts && !checking ? conflicts(game) : [];
  const bad = [...wrong, ...repeats.filter(c => !game?.givens[c])];
  const full = running && b.every(Boolean);
  function eraseSelected(g: Game) {
    return g.selected !== null && wrong.includes(g.selected) ? eraseMistake(g) : erase(g);
  }
  const followingPuzzle = page === "play" && game?.completed && !game.dailyDate ? nextPuzzle(puzzles, state, game.difficulty) : null;
  const followingDay = completed && game?.dailyDate ? nextDaily(state,game.dailyDate,today) : null;
  const onlyActiveLeft = modal?.kind === "new" && modal.replay && state.normal &&
    !state.normal.completed && state.normal.difficulty === modal.level &&
    !state.results.some(r => !r.dailyDate && r.puzzleId === state.normal!.puzzleId);
  if (!loaded)
    return (
      <main className="boot">
        <img src="./icon.svg" width="80" />
        <h1>Судоку</h1>
        <p>{failure || "Готовим поле…"}</p>
        {failure && (
          <button onClick={() => location.reload()}>Повторить загрузку</button>
        )}
      </main>
    );
  return (
    <main
      onClickCapture={(e) => {
        const target = (e.target as HTMLElement).closest("button");
        // A second tap on the final number can now land on the result action.
        // Only guard that change of target, never keyboard or consecutive moves.
        if (e.detail && target?.closest(".game-controls")) {
          const { clientX: x, clientY: y } = e;
          const at = performance.now(), last = lastPlayTap.current;
          if (!completed) lastPlayTap.current = { x, y, at };
          else if (last && at - last.at < 400 && Math.hypot(x - last.x, y - last.y) < 25) {
            e.stopPropagation();
            return;
          }
        }
        if (
          target &&
          !target.disabled &&
          !target.closest(".board,.game-controls") &&
          state.settings.sound &&
          !external &&
          !adBusy
        )
          playSound("mode");
      }}
      className={`app page-${page} ${page === "play" ? "game-page" : ""} ${platform.adsAvailable ? "monetized" : ""} ${state.settings.largeDigits ? "large-digits" : ""}`}
    >
      <header className="top">
        {page === "home" && (
          <button className="home-profile" aria-label="Профиль" onClick={() => setPage("profile")}>
            <HomeIcon name="profile" />
            <span>{state.profile?.name || "Профиль"}</span>
          </button>
        )}
        <button
          className="icon-button"
          onClick={page === "home" ? showSettings : activeGuide || checking ? () => setPage("home") : back}
          aria-label={
            page === "home"
              ? "Настройки"
              : (page === "settings" && settingsOrigin.current === "play") ||
                  page === "tutorial" ||
                  page === "privacy" || page === "trophies"
                ? "Назад"
                : "На главную"
          }
        >
          <Glyph name={page === "home" ? "settings" : "back"} />
        </button>
        {page === "play" && game ? (
          <div className="game-heading">
            <svg className="level-mark" viewBox="0 0 22 22" aria-hidden="true">
              <rect x="1" y="12" width="5" height="8" rx="1.8" />
              <rect x="8" y="7" width="5" height="13" rx="1.8" opacity={game.difficulty === "EASY" ? .22 : 1} />
              <rect x="15" y="2" width="5" height="18" rx="1.8" opacity={game.difficulty === "HARD" ? 1 : .22} />
            </svg>
            <strong>{labels[game.difficulty]}
              {game.dailyDate && <small>{game.dailyDate}</small>}
              {game.replay && <small>Повтор</small>}
              {game.practiceStage && !completed && <small>Практика {game.practiceStage}/{practiceSize}</small>}
            </strong>
            <div className="clock">
              {state.settings.showTimer && (
                <>
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <circle cx="10" cy="10" r="8" /><path strokeLinecap="round" d="M10 5v5l3 2" />
                  </svg>
                  <GameTimer key={game.id} clock={clock} running={running} value={game.activeMs}/>
                </>
              )}
            </div>
          </div>
        ) : <span className="wordmark">Судоку</span>}
        <span className="save-status" role="status" aria-live="off">
          {saving ? "Сохраняем…" : "Сохранено"}
        </span>
        {page === "play" && game && !completed && (
          <button
            className="icon-button"
            aria-label="Пауза"
            onClick={() => {
              clock.current.setRunning(false, performance.now());
              checkpoint();
              setPaused(true);
            }}
          >
            <Glyph name="pause" />
          </button>
        )}
        {page === "play" && (
          <button
            className="icon-button"
            aria-label="Настройки"
            onClick={showSettings}
          >
            <Glyph name="settings" />
          </button>
        )}
      </header>
      {failure && (
        <aside className="error" role="alert">
          <p>{failure}</p>
          <button
            onClick={() => {
              if (bootFailure) {
                location.reload();
                return;
              }
              void queue
                .current!.saveLocal(lastSubmitted.current ?? sref.current)
                .then(() => {
                  if (isAndroid() && lastSubmitted.current) delivery.committed(lastSubmitted.current);
                  setFailure("");
                })
                .catch(() => {});
            }}
          >
            Повторить сохранение
          </button>
        </aside>
      )}
      <div className="screen-viewport">
        <div
          key={page}
          className={`screen-content ${page === "home" ? "screen-back" : ""}`}
        >
          {page === "home" && (
            <Home
              state={state} today={today} disabled={Boolean(failure) || profileBusy}
              start={level => requestNew(level, "quick")} resume={resume} choose={() => { menuAction("choose"); setModal({ kind: "difficulty" }); }}
              daily={() => daily(today,"today")} calendar={() => {menuAction("calendar");setPage("daily");}}
              tutorial={showTutorial} stats={() => setPage("stats")} trophies={showTrophies}
            />
          )}

          {page === "play" && game && (
            <section className={`play ${completed ? "play-completed" : ""} ${activeGuide ? "guided" : ""}`}>
              <div className="game-layout">
                <div className="board-wrap">
                  <div
                    key={game.id}
                    className={`board board-arrive ${!completed && (paused || external) ? "hidden-board" : ""}`}
                    role="group"
                    aria-label="Поле судоку 9 на 9"
                    aria-describedby={opening ? "opening-cue" : cue ? "practice-cue" : undefined}
                  >
                    {b.map((d, c) => {
                      const help = frame && guideCell(frame, c,
                        activeGuide?.guide.technique === "error" && activeGuide.guide.cell === c,
                        !d && !game.notes[c] && selected !== c &&
                          (activeGuide?.guide.technique === "gap" || frame.focus.includes(c)));
                      const focusDigit =
                          game.inputMode === "digit"
                            ? game.activeDigit
                            : selected === null
                              ? null
                              : b[selected],
                        same =
                          state.settings.highlightSame &&
                          Boolean(focusDigit) &&
                          d === focusDigit,
                        classes = [
                          "cell",
                          success?.delays.has(c) ? "group-complete" : "",
                          game.givens[c] ? "given" : "entry",
                          help?.classes ?? "",
                          opening && openingBox.includes(c) ? "opening-area" : "",
                          cue?.area.includes(c) ? "coach-area" : "",
                          cue?.focus.includes(c) ? "coach-focus" : "",
                          !cue && !opening && !frame && state.settings.highlightAreas && related.includes(c)
                            ? "related"
                            : "",
                          !completed && !cue && !frame && same ? "same" : "",
                          !completed && selected === c ? "selected" : "",
                          bad.includes(c) ? "bad" : repeats.includes(c) ? "conflict-peer" : "",
                          trace?.history && trace.cell === c ? "history-changed" : "",
                          c % 9 === 2 || c % 9 === 5 ? "block-right" : "",
                          Math.floor(c / 9) === 2 || Math.floor(c / 9) === 5
                            ? "block-bottom"
                            : "",
                        ].join(" ");
                      return (
                        <button
                          key={c}
                          data-cell={c}
                          className={classes}
                          style={success?.delays.has(c) ? { animationDelay: `${success.delays.get(c)}ms` } : undefined}
                          aria-invalid={bad.includes(c) || undefined}
                          disabled={!running || Boolean(failure)}
                          tabIndex={
                            selected === c || (selected === null && c === (opening ? openingCell : 0))
                              ? 0
                              : -1
                          }
                          aria-pressed={!completed && selected === c}
                          aria-label={`Строка ${Math.floor(c / 9) + 1}, столбец ${(c % 9) + 1}, ${d ? `цифра ${d}${game.givens[c] ? ", исходная" : ""}` : `пусто${game.notes[c] ? `, заметки ${digits(game.notes[c]).join(", ")}` : ""}`}${wrong.includes(c) ? ", ошибка" : repeats.includes(c) ? ", повтор" : ""}${help?.description ?? ""}${cue?.focus.includes(c) ? ", выделенная клетка" : ""}${opening && c === openingCell ? ", пропуск в нижнем левом квадрате" : ""}`}
                          onClick={() =>
                            gameAction((g) =>
                              chooseCell(g, c, state.settings.autoNotes),
                            )
                          }
                        >
                          {trace?.cell === c && trace.erased > 0 && !d && !frame &&
                            <span className="erased-digit" aria-hidden="true" data-digit={trace.erased} />}
                          {d ? (
                            <span className={game.givens[c] ? "given-digit" : "entered-digit"} key={d}>{d}</span>
                          ) : help?.marks && !(game.noteMode && game.notes[c]) ? help.marks : (
                            <span className="notes">
                              {Array.from({ length: 9 }, (_, i) => (
                                <i key={`${i}:${Boolean(game.notes[c] & (1 << (i + 1)))}`} className={game.notes[c] & (1 << (i + 1)) ? "note-present" : ""}>
                                  {game.notes[c] & (1 << (i + 1)) ? i + 1 : ""}
                                </i>
                              ))}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {!completed && (paused || external) && (
                    <div className="pause-cover">
                      <Glyph name="pause" />
                      <h2>Пауза</h2>
                      <p>Время остановлено</p>
                      <button
                        className="primary"
                        onClick={() => {
                          setPaused(false);
                        }}
                        disabled={external}
                      >
                        Продолжить
                      </button>
                    </div>
                  )}
                </div>
                <div className="game-controls">
                  {completed ? (
                    <div className={game.dailyDate ? "result daily-result reward-result" : game.practiceStage ? "result practice-result reward-result" : "result"}>
                      <div className="win-heading">
                        <WinMark />
                        <div>
                          <h2 aria-live="polite">Судоку решено</h2>
                          <p className="result-caption">
                            {game.hints ? "Все цифры на своих местах" : "Все цифры вписаны вами"}
                          </p>
                        </div>
                      </div>
                      {game.practiceStage && <PracticeProgress results={state.results} next={followingPuzzle?.practiceStage} />}
                      {game.dailyDate &&
                        (() => {
                          const p = monthProgress(
                            state.daily,
                            game.dailyDate.slice(0, 7),
                          );
                          return (
                            <button
                              className="month-reward"
                              onClick={showTrophies}
                            >
                              <span>
                                Месяц: {p.solved}/{p.total}
                              </span>
                              <strong>
                                {p.solved === 7
                                  ? "Бронзовая медаль получена"
                                  : p.solved === 15
                                    ? "Серебряная медаль получена"
                                    : p.tier === 3
                                      ? "Золотая медаль получена"
                                      : `До следующей медали: ${p.target - p.solved}`}
                              </strong>
                              <progress value={p.solved} max={p.total} />
                            </button>
                          );
                        })()}
                      <button
                        className="primary"
                        disabled={saving || adBusy || Boolean(failure)}
                        onClick={() =>
                          game.dailyDate
                            ? void leaveResult(followingDay ? "daily" : "home")
                            : void leaveResult("new")
                        }
                      >
                        {game.dailyDate ? followingDay ? `Задача за ${followingDay.split("-").reverse().join(".")}` : "На сегодня всё · В меню" : followingPuzzle ? "Следующая задача" : "Повторить уровень"}
                        <HomeIcon name="arrow" />
                      </button>
                      {game.dailyDate && <button className="text-button" disabled={adBusy} onClick={()=>{setCalendarMonth(game.dailyDate!.slice(0,7));setPage("daily")}}>К календарю</button>}
                      <button
                        className="text-button"
                        disabled={adBusy || Boolean(failure)}
                        onClick={() => void leaveResult("home")}
                      >
                        На главную
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="move-cue">
                        {activeGuide ? (
                          <GuidePanel {...activeGuide}
                            digitFirst={game.inputMode === "digit"}
                            targetSelected={selected === activeGuide.guide.cell}
                            change={index => showGuide(activeGuide.guide, index)}
                            close={() => setOpenGuide(null)}
                            apply={() => {
                              const { guide } = activeGuide;
                              gameAction(g => applyGuide(g, guide, state.settings.autoNotes), saved =>
                                guideEvent(guide.technique === "error" ? "hint_erased" : "hint_applied", saved));
                              setOpenGuide(null);
                            }}
                          />
                        ) : !running ? null : opening ? (
                          <div className="start-instruction opening-cue" id="opening-cue" role="status">
                            <strong>Какой цифры не хватает в квадрате?</strong>
                            <span>{selected === openingCell
                              ? "Цифры от 1 до 9 не повторяются"
                              : "Нажмите на «?» и выберите цифру"}</span>
                          </div>
                        ) : cue ? (
                          <p className="start-instruction practice-cue" id="practice-cue" role="status">{cue.text}</p>
                        ) : checking ? (
                          <div className={`check-result ${wrong.length ? "warning" : "success"}`}>
                            <p role="status">{wrong.length
                              ? game.inputMode === "digit" ? "Выберите цифру и замените ошибку на поле" : "Замените или сотрите подчёркнутую цифру"
                              : game.entries.some(Boolean) ? "Ошибок нет. Всё верно!" : "Сначала впишите цифру"}</p>
                            <button aria-label="Закрыть проверку" onClick={() => setChecked(false)}>×</button>
                          </div>
                        ) : full ? (
                          <div className="full-warning warning">
                            <p role="status">Поле заполнено, но есть ошибки</p>
                            <button onClick={checkBoard}>Показать</button>
                          </div>
                        ) : (
                          <p className={`start-instruction ${success ? "success" : selected !== null && bad.includes(selected) ? "warning" : game.noteMode ? "noting" : ""}`} role="status">
                            {success ? <><Glyph name="check" />{success.message}</>
                              : selected !== null && repeats.includes(selected) ? conflictText(b, selected)
                              : selected !== null && wrong.includes(selected) ? "Здесь нужна другая цифра"
                              : instruction(game)}
                          </p>
                        )}
                      </div>
                      <div className="tools">
                        <button
                          onClick={() => historyStep()}
                          disabled={!running || !game.undo.length}
                        >
                          <Glyph name="undo" />
                          <span>Отмена</span>
                        </button>
                        <button
                          onClick={() => gameAction(eraseSelected)}
                          disabled={
                            !running ||
                            selected === null ||
                            (!game.entries[selected] && !game.notes[selected])
                          }
                        >
                          <Glyph name="erase" />
                          <span>Стереть</span>
                        </button>
                        <button
                          aria-label="Заметки"
                          aria-pressed={game.noteMode}
                          onClick={() =>
                            gameAction((g) => ({ ...g, noteMode: !g.noteMode }))
                          }
                          disabled={!running}
                        >
                          <Glyph name="note" />
                          <span>{game.noteMode ? "Заметки ✓" : "Заметки"}</span>
                        </button>
                        {!activeGuide && (
                          <button className="ask-hint" disabled={!running} onClick={askForHelp}>
                            <Glyph name="hint" />
                            <span>Подсказка</span>
                          </button>
                        )}
                      </div>
                      <div className="numpad" aria-label="Ввод цифр">
                        {digits(0x3fe).map(d => {
                          const complete = digitComplete(game, d);
                          return (
                            <button
                              key={d}
                              onPointerDown={e => { if (e.isPrimary) e.currentTarget.dataset.down = ""; }}
                              onPointerUp={releaseKey}
                              onPointerCancel={releaseKey}
                              onPointerLeave={releaseKey}
                              onLostPointerCapture={releaseKey}
                              disabled={
                                !running ||
                                (game.inputMode === "digit"
                                  ? complete
                                  : selected === null || Boolean(game.givens[selected]) ||
                                    (complete && !game.noteMode && game.entries[selected] !== d) ||
                                    (game.noteMode && Boolean(game.entries[selected])))
                              }
                              onClick={() =>
                                gameAction((g) =>
                                  chooseDigit(g, d, state.settings.autoNotes),
                                )
                              }
                              aria-label={`Ввести ${d}`}
                              aria-pressed={
                                game.inputMode === "digit" &&
                                game.activeDigit === d
                              }
                              className={`${game.noteMode ? "pencil" : ""} ${complete ? "digit-complete" : ""}`}
                            >
                              {d}
                              {complete ? <small>✓</small> : state.settings.showRemaining && (
                                <small>{Math.max(0, 9 - b.filter(n => n === d).length)}</small>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="secondary-tools">
                        <details className="mode-picker">
                          <summary aria-label="Режим ввода">
                            {game.inputMode === "digit"
                              ? "Цифра → клетки"
                              : "Клетка → цифра"}{" "}
                            <span>⌄</span>
                          </summary>
                          <div
                            className="input-modes"
                            role="group"
                            aria-label="Способ ввода"
                          >
                            {(["cell", "digit"] as const).map((mode) => (
                              <button
                                key={mode}
                                disabled={!running}
                                aria-pressed={
                                  (game.inputMode ?? "cell") === mode
                                }
                                onClick={(e) => {
                                  gameAction((g) => ({
                                    ...g,
                                    inputMode: mode,
                                    activeDigit: null,
                                  }));
                                  e.currentTarget
                                    .closest("details")
                                    ?.removeAttribute("open");
                                }}
                              >
                                {mode === "cell"
                                  ? "Клетка → цифра"
                                  : "Цифра → клетки"}
                              </button>
                            ))}
                          </div>
                        </details>
                        <button
                          disabled={!running || !game.redo.length}
                          onClick={() => historyStep(true)}
                        >
                          <Glyph name="redo" />
                          <span>Повтор</span>
                        </button>
                        <button
                          disabled={!running}
                          onClick={checkBoard}
                        >
                          <Glyph name="check" />
                          <span>Проверить</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
              {(platform.adsAvailable) &&
                !completed && (
                  <div
                    ref={banner}
                    className="ad-slot"
                    aria-label="Место для рекламы"
                  >
                    <span>Реклама</span>
                  </div>
                )}
            </section>
          )}
          {page === "settings" && (
            <section className="simple">
              <h1>Настройки</h1>
              <h2>Оформление</h2>
              <div className="levels" aria-label="Цветовая тема">
                {(["system", "light", "dark"] as const).map((t, i) => (
                  <button
                    key={t}
                    aria-pressed={state.settings.theme === t}
                    className={state.settings.theme === t ? "active" : ""}
                    onClick={() => settings({ theme: t })}
                  >
                    {["Как в системе", "Светлое", "Тёмное"][i]}
                  </button>
                ))}
              </div>
              {(
                [
                  [
                    "Экран",
                    [
                      [
                        "largeDigits",
                        "Крупные цифры",
                        "Увеличить цифры на поле",
                      ],
                      [
                        "showRemaining",
                        "Счётчики на клавишах",
                        "Сколько раз ещё нужно поставить каждую цифру",
                      ],
                      [
                        "showTimer",
                        "Показывать таймер",
                        "При скрытом таймере время тоже учитывается",
                      ],
                      [
                        "keepAwake",
                        "Не выключать экран",
                        "Только во время активной игры",
                      ],
                    ],
                  ],
                  [
                    "Подсветка",
                    [
                      [
                        "highlightAreas",
                        "Строка, столбец и блок",
                        "Области выбранной клетки",
                      ],
                      [
                        "highlightSame",
                        "Одинаковые цифры",
                        "Все вхождения выбранной цифры",
                      ],
                      [
                        "conflicts",
                        "Подсвечивать конфликты",
                        "Повторы в строке, столбце или блоке",
                      ],
                      [
                        "autoCheck",
                        "Проверять ввод по решению",
                        "Неверные цифры подчёркиваются сразу",
                      ],
                    ],
                  ],
                  [
                    "Управление",
                    [
                      [
                        "autoNotes",
                        "Убирать связанные заметки",
                        "Ввод убирает эту цифру из заметок соседних клеток. Отмена возвращает их.",
                      ],
                      ["sound", "Звуки", "Отклик на ввод и действия"],
                      ["haptics", "Вибрация", "Лёгкий отклик на ввод цифр и завершение областей"],
                    ],
                  ],
                ] as const
              ).map(([title, items]) => (
                <section className="settings-group" key={title}>
                  <h2>{title}</h2>
                  {items.filter(([key]) => (key !== "keepAwake" || touchUI) && (key !== "haptics" || isAndroid())).map(([key, label, description]) => (
                    <label className="setting" key={key}>
                      <span>
                        <strong>{label}</strong>
                        <small>{description}</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={state.settings[key]}
                        onChange={(e) => settings({ [key]: e.target.checked })}
                      />
                    </label>
                  ))}
                </section>
              ))}
              <button className="text-button" onClick={showTutorial}>
                Как играть <HomeIcon name="arrow" />
              </button>
              {!touchUI && <><h2>Управление с клавиатуры</h2>
              <p className="help">
                Стрелки — выбор клетки. 1–9 — ввод.
                <br />N — заметки. Delete — стереть.
                <br />Z — отменить. Y — повторить. Esc — назад.
              </p></>}
              <button
                className="text-button"
                onClick={() => setPage("privacy")}
              >
                Конфиденциальность и данные <HomeIcon name="arrow" />
              </button>
              <p className="footnote">Версия {appVersion} · Банк 2 · Ежедневные 2</p>
            </section>
          )}
          {page === "profile" && <Profile key={`${accountId}:${state.profile?.updatedAt}`} state={state} accountId={accountId} available={platform.accounts.available} busy={profileBusy} message={syncMessage}
            rename={name=>{void persist({...sref.current,revision:sref.current.revision+1,profile:{name,updatedAt:Date.now()}})}}
            connect={()=>void profileAction('connect')} sync={()=>void profileAction('sync')} disconnect={()=>void profileAction('disconnect')} trophies={showTrophies} />}
          {page === "stats" && <Statistics state={state} />}
          {page === "daily" && (
            <Calendar
              daily={state.daily}
              today={today}
              end={DAILY_END}
              start={DAILY_START}
              open={daily}
              initialMonth={calendarMonth}
              onMonthChange={setCalendarMonth}
              trophies={showTrophies}
            />
          )}
          {page === "trophies" && (
            <Trophies
              daily={state.daily}
              today={today < DAILY_END ? today : DAILY_END}
              start={DAILY_START}
              open={(month) => {
                setCalendarMonth(month);
                setPage("daily");
              }}
            />
          )}
          {page === "tutorial" && <Tutorial done={back} />}
          {page === "privacy" && (
            <section className="simple">
              <h1>Конфиденциальность</h1>
              <p>Имя профиля, партии, заметки, настройки и статистика сохраняются на устройстве. Удаление приложения или его данных может удалить прогресс.</p>
              {platform.accounts.available && <p>По вашему желанию профиль и прогресс сохраняются в облаке платформы. Отключение облака не удаляет ранее отправленные данные.</p>}
              {platform.id === 'rustore' || isAndroid() ? <>
                <p>Для рекламы используется Yandex Mobile Ads, для статистики работы игры и диагностики ошибок — AppMetrica. Эти сервисы могут обрабатывать рекламные и технические идентификаторы, IP-адрес, сведения об устройстве, события использования и ошибки.</p>
                <p>Имя локального профиля, полное поле и заметки не передаются в игровые события аналитики. Доступ к контактам и точной геолокации не запрашивается.</p>
              </> : <p>{platform.id === 'yandex' ? 'В Яндекс Играх используются SDK платформы, её реклама и правила обработки данных.' : 'Обычная веб-версия не подключает рекламные сети и игровую аналитику.'}</p>}
              <p><a href="https://danilah.github.io/sudoku-doku/privacy.html" target="_blank" rel="noreferrer">Политика конфиденциальности</a></p>
              <p><a href="https://yandex.ru/legal/confidential/" target="_blank" rel="noreferrer">Политика конфиденциальности Яндекса</a></p>
              <p>Разработчик: Хитев Данила Сергеевич.<br/><a href="mailto:hityov.danila@yandex.ru">hityov.danila@yandex.ru</a></p>
            </section>
          )}
        </div>
      </div>
      {modal && (
        <ModalView key={modal.kind} close={() => setModal(null)}>
          <>
            {modal.kind === "difficulty" ? (
              <>
                <h2>Выберите сложность</h2>
                <div className="difficulty-list">{levels.map(level => <button key={level} aria-label={labels[level]} onClick={() => requestNew(level)}><span>{labels[level]}</span><small>{bankProgress(puzzles,state.results,level).solved}/{bankProgress(puzzles,state.results,level).total}</small><HomeIcon name="arrow" /></button>)}</div>
              </>
            ) : (
              <>
                <span className="eyebrow">НОВАЯ ПАРТИЯ</span>
                <h2>
                  {modal.replay
                    ? onlyActiveLeft ? "Осталась текущая задача" : "Все задачи уровня решены."
                    : "Заменить текущую партию?"}
                </h2>
                <p>
                  {modal.replay
                    ? onlyActiveLeft
                      ? "Других нерешённых задач этого уровня нет. Можно заменить текущую партию повтором другой задачи."
                      : state.normal && !state.normal.completed
                        ? "Повтор заменит текущую партию и её заметки. Решённые задачи останутся в статистике."
                        : "Можно повторить задачи этого уровня. Повторы учитываются как отдельные партии."
                    : "Текущее поле и его заметки будут заменены. Решённые партии останутся в статистике."}
                </p>
                <button
                  className="primary"
                  onClick={() => start(modal.level, modal.replay)}
                >
                  {modal.replay ? "Начать повтор" : "Заменить и начать"}
                </button>
                <button className="text-button" onClick={() => setModal(null)}>
                  Отмена
                </button>
              </>
            )}
          </>
        </ModalView>
      )}
      {(adBusy || profileBusy) && (
        <div className="transition" role="status">
          {profileBusy ? "Синхронизация…" : "Переходим…"}
        </div>
      )}
    </main>
  );
}
function ModalView({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => prev?.focus();
  }, []);
  return (
    <div className="modal-backdrop" onClick={close}>
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Диалог игры"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
          if (e.key === "Tab") {
            const els = ref.current!.querySelectorAll<HTMLElement>(
              "button:not(:disabled),a,input",
            );
            if (!els.length) return;
            const first = els[0],
              last = els[els.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <button
          className="modal-close"
          aria-label="Закрыть диалог"
          onClick={close}
        >
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
