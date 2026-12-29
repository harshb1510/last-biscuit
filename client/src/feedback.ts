import { loadMuted } from "./storage.ts";

/**
 * Sound and vibration. The notes are generated, so there are no audio files to
 * download. iPhones don't let web pages vibrate, so there it's sound only.
 */
let audio: AudioContext | null = null;

// Browsers only allow sound after a touch, so the first one switches it on.
window.addEventListener("pointerdown", () => {
  audio ??= new AudioContext();
  if (audio.state !== "running") void audio.resume();
});

function playNotes(frequencies: number[], volume: number) {
  if (!audio || audio.state !== "running" || loadMuted()) return;
  frequencies.forEach((frequency, i) => {
    const start = audio!.currentTime + i * 0.13;
    const note = audio!.createOscillator();
    const gain = audio!.createGain();
    note.type = "triangle";
    note.frequency.value = frequency;
    // Fades out instead of stopping dead, which would click.
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    note.connect(gain).connect(audio!.destination);
    note.start(start);
    note.stop(start + 0.35);
  });
}

function vibrate(pattern: number[]) {
  if (!loadMuted()) navigator.vibrate?.(pattern);
}

export function announceTurn() {
  playNotes([660], 0.12);
  vibrate([40]);
}

export function announceWin() {
  playNotes([523, 659, 784, 1047], 0.25);
  vibrate([80, 60, 80, 60, 200]);
}
