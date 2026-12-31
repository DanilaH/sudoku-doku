/** performance.now() is monotonic and only meaningful in the current process. */
export class ActiveClock {private started:number|null=null;private accumulated=0;constructor(ms=0){this.accumulated=ms}setRunning(running:boolean,now:number){if(running&&this.started===null)this.started=now;if(!running&&this.started!==null){this.accumulated+=Math.max(0,now-this.started);this.started=null}}value(now:number){return this.accumulated+(this.started===null?0:Math.max(0,now-this.started))}}

export const formatTime = (ms: number) => {
  const t = Math.floor(ms / 1000);
  return `${Math.floor(t / 60)
    .toString()
    .padStart(2, "0")}:${(t % 60).toString().padStart(2, "0")}`;
};
