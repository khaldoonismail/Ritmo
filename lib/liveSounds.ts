// Every sound a game has put on the audio clock and not yet finished or
// cancelled (drum strokes, backing notes, clicks…), across all its buses.
//
// The game buses (Rhythm Voyage's VoyageBus, Rainbow Stage's StageBus) add
// each source here when they schedule it and take it out when it ends or
// when the bus is cancelled. So after Stop, Pause, Exit, a mode or level
// change, or the page going to the background, liveSoundCount() must be 0:
// scripts/check-audio-stops.ts checks that, and in the browser it can be
// read as window.__ritmoLiveSounds() while testing.

const live = new Set<AudioScheduledSourceNode>();

export function trackSource(n: AudioScheduledSourceNode, onGone?: () => void): void {
  live.add(n);
  // addEventListener, not onended: playSample's own onended (which
  // disconnects the node) must keep working.
  n.addEventListener("ended", () => {
    live.delete(n);
    onGone?.();
  });
}

export function untrackSource(n: AudioScheduledSourceNode): void {
  live.delete(n);
}

export function liveSoundCount(): number {
  return live.size;
}

if (typeof window !== "undefined") (window as unknown as { __ritmoLiveSounds?: () => number }).__ritmoLiveSounds = liveSoundCount;
