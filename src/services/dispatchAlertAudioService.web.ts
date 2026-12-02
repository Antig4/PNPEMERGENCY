/**
 * PNP EmergencyLink — Patrol Officer Emergency Dispatch Alert Audio Service (Web)
 *
 * Mirrors Station Web's alertAudioService cadence (three-beep WAV / 880Hz Web Audio
 * synthesis fallback) without importing any native audio modules on Web.
 */

const ALERT_WAV_URL = '/pnp_emergency_dispatch_alert.wav';

class DispatchAlertAudioServiceWeb {
  private audio: HTMLAudioElement | null = null;
  private isPlaying = false;
  private loopTimeoutId: ReturnType<typeof setTimeout> | null = null;

  private initAudio() {
    if (typeof window === 'undefined' || this.audio) return;
    try {
      const el = new Audio(ALERT_WAV_URL);
      el.preload = 'auto';
      el.loop = false;
      el.volume = 0.95;
      el.addEventListener('ended', () => {
        if (this.isPlaying) {
          this.scheduleNextPlay(700);
        }
      });
      this.audio = el;
      el.load();
    } catch (_) {}
  }

  private scheduleNextPlay(delayMs: number) {
    if (this.loopTimeoutId !== null) clearTimeout(this.loopTimeoutId);
    this.loopTimeoutId = setTimeout(() => {
      if (this.isPlaying) this.playOnce();
    }, delayMs);
  }

  private playOnce() {
    if (!this.isPlaying) return;
    this.initAudio();
    if (this.audio) {
      this.audio.currentTime = 0;
      const p = this.audio.play();
      if (p !== undefined) {
        p.catch(() => {
          this.playFallbackTone();
          this.scheduleNextPlay(1500);
        });
        return;
      }
    }
    this.playFallbackTone();
    this.scheduleNextPlay(1500);
  }

  private playFallbackTone() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;
      const ctx = new AudioCtxClass();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const now = ctx.currentTime;
      const beepFreq = 880;
      const beepDur = 0.12;
      const gap = 0.08;

      for (let i = 0; i < 3; i++) {
        const start = now + i * (beepDur + gap);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = beepFreq;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.6, start + 0.01);
        gain.gain.setValueAtTime(0.6, start + beepDur - 0.01);
        gain.gain.linearRampToValueAtTime(0, start + beepDur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + beepDur);
      }

      setTimeout(() => ctx.close().catch(() => {}), (3 * (beepDur + gap) + 0.3) * 1000);
    } catch (_) {}
  }

  public startAlert() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.initAudio();
    this.playOnce();
  }

  public stopAlert() {
    this.isPlaying = false;
    if (this.loopTimeoutId !== null) {
      clearTimeout(this.loopTimeoutId);
      this.loopTimeoutId = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
  }
}

export const dispatchAlertAudioService = new DispatchAlertAudioServiceWeb();
