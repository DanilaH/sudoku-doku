// The surrounding artwork is decorative. The numbers are always real DOM
// cells from the opening puzzle or the player's save, including in dark mode.
export function PaperAccents({ saved }: { saved: boolean }) {
  return (
    <svg className="paper-accents" viewBox="-160 -100 320 200" aria-hidden="true" focusable="false">
      <g fill="none" strokeLinecap="round">
        <path d="M-142 31c16-14 46-11 41 5-4 14-23-3-11-13l15-14"
          stroke="currentColor" strokeWidth="2.6" strokeDasharray="4 6" />
        <path d="M-106-51l-13-7m17-3-7-13m19 11-1-11" stroke="#f6ac26" strokeWidth="4" />
        <path d={saved ? "M59 98q22-2 36-6" : "M42 89q20-6 38-6"} stroke="currentColor" strokeWidth="3.5" />
      </g>
      <path fill="currentColor" d="M108-74q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11Z" />
      <path fill="#ffb82e" d="M-113 53q2 12 12 13-10 2-12 13-2-11-12-13 10-1 12-13Zm-22-58q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7Z" />
      <circle cx="136" cy="42" r="3.5" fill="currentColor" />
      <g transform={saved ? "translate(96 91) rotate(21)" : "translate(64 82) rotate(34)"}>
        <g className="pencil-art">
          <path fill="#172b5326" transform="translate(5 4)" d="M0 0-12-30v-96q0-7 7-7H5q7 0 7 7v96Z" />
          <path fill="#ff8078" d="M-12-105v-21q0-7 7-7H5q7 0 7 7v21Z" />
          <path fill="#c94952" d="M6-133q6 0 6 7v16H6Z" />
          <path fill="#ffe1ae" d="M0 0-12-30v-12h24v12Z" />
          <path fill="#eda967" d="m0 0 5-37h7v7Z" />
          <path fill="#23395c" d="M0 0-4-10q4-3 8 0Z" />
          <path fill="#ffc239" d="M-12-30v-78h24v78l-7-4-9 4-4-4Z" />
          <path fill="#ffdf69" d="M-12-30v-78h6v76l-2-2Z" />
          <path fill="#e68a20" d="M5-34v-74h7v78Z" />
          <rect x="-12.5" y="-118" width="25" height="12" rx="2" fill="#93aecb" />
          <path fill="#dce9f9" d="M-10-118h7v12h-7z" />
          <path stroke="#526a91" strokeWidth="1.5" d="M-12-115h24m-24 6h24" />
        </g>
      </g>
    </svg>
  );
}

export function WinMark() {
  return (
    <svg className="win-mark" viewBox="-94 -41 188 82" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="win-sparks">
        <path fill="#ffb62c" d="M-62-24q1 11 11 12-10 1-11 12-1-11-11-12 10-1 11-12Zm128 20q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11Z" />
        <path stroke="currentColor" strokeLinecap="round" strokeWidth="4" d="m-75 13-7 4m38-36-7-10m93 10 9-10m21 9 7-5m-129 53-6 5" />
        <circle cx="-84" cy="-7" r="3" fill="var(--focus)" />
        <circle cx="54" cy="-5" r="3.5" fill="var(--focus)" />
        <circle cx="48" cy="29" r="3" fill="#ffb62c" />
      </g>
      <g className="win-seal">
        <path fill="#315bd5" d="m-14 7-17 30 13-3 7 7 13-26 9 26 7-7 13 3L14 7Z" />
        <path fill="#1a409a" d="m-14 7-9 16q23 15 46 0l-9-16Z" />
        <circle cy="-6" r="33" fill="#e99518" />
        <circle cy="-8" r="33" fill="#ffca47" />
        <circle cy="-8" r="26.5" fill="var(--success)" stroke="#fff0ac" strokeWidth="3" />
        <path className="win-tick" d="m-12-7 8 8 16-18" stroke="var(--success-bg)" strokeWidth="6"
          fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
