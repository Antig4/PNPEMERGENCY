/**
 * PNP EmergencyLink — Police Station Emergency Alert Audio Service
 *
 * Uses the original three-beep dispatch WAV file:
 *   /pnp_emergency_dispatch_alert.wav  (in admin-web/public/)
 *
 * Loops the three-beep WAV cleanly while an emergency alert is active.
 * Features:
 *   - Auto-unlock on any user interaction (click, key, touch, pointer)
 *   - Automatic recovery if initial autoplay is blocked by browser policy
 *   - Clean Web Audio API synthesis fallback
 *   - Immediate stop when station receives / acknowledges report
 */

class AlertAudioService {
  private audio: HTMLAudioElement | null = null;
  private isPlaying: boolean = false;
  private isMutedState: boolean = false;
  private isAutoplayBlocked: boolean = false;
  private loopTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private audioReady: boolean = false;
  private listeners: Set<(active: boolean) => void> = new Set();
  private blockListeners: Set<(blocked: boolean) => void> = new Set();

  // ─── Audio Element Bootstrap ───────────────────────────────────────────────
  private initAudio() {
    if (typeof window === 'undefined') return;
    if (this.audio) return;

    try {
      const el = new Audio('/pnp_emergency_dispatch_alert.wav');
      el.preload = 'auto';
      el.loop = false;
      el.volume = 0.95;

      el.addEventListener('canplaythrough', () => {
        this.audioReady = true;
      });

      el.addEventListener('error', (e) => {
        console.warn('[alertAudioService] WAV load warning — using Web Audio fallback if needed', e);
        this.audioReady = false;
      });

      // Loop after each playback finishes if still active
      el.addEventListener('ended', () => {
        if (this.isPlaying && !this.isMutedState) {
          this.scheduleNextPlay(700); // 700 ms pause between 3-beep loops
        }
      });

      this.audio = el;
      el.load();
    } catch (e) {
      console.warn('[alertAudioService] Audio element initialization error:', e);
    }
  }

  // ─── Schedule next repetition ──────────────────────────────────────────────
  private scheduleNextPlay(delayMs: number) {
    this.clearLoopTimeout();
    this.loopTimeoutId = setTimeout(() => {
      if (this.isPlaying && !this.isMutedState) {
        this.playOnce();
      }
    }, delayMs);
  }

  private clearLoopTimeout() {
    if (this.loopTimeoutId !== null) {
      clearTimeout(this.loopTimeoutId);
      this.loopTimeoutId = null;
    }
  }

  // ─── Play one pass of the WAV (or Web Audio fallback) ─────────────────────
  private playOnce() {
    if (this.isMutedState || !this.isPlaying) return;
    this.initAudio();

    if (this.audio) {
      this.audio.currentTime = 0;
      const playPromise = this.audio.play();

      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            this.setBlockedState(false);
          })
          .catch((err) => {
            console.warn('[alertAudioService] play() blocked by browser autoplay policy:', err.name);
            this.setBlockedState(true);
            // Autoplay was blocked by browser. Try synthesized tone or retry in 1.5s
            this.playFallbackTone();
            this.scheduleNextPlay(1500);
          });
        return;
      }
    }

    // Fallback if audio element unavailable
    this.playFallbackTone();
    this.scheduleNextPlay(1500);
  }

  // ─── Web Audio Fallback (three synthetic beeps) ───────────────────────────
  private playFallbackTone() {
    if (typeof window === 'undefined' || this.isMutedState) return;
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;
      const ctx = new AudioCtxClass();

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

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
    } catch {
      // Ignore fallback synth errors
    }
  }

  private setBlockedState(blocked: boolean) {
    if (this.isAutoplayBlocked !== blocked) {
      this.isAutoplayBlocked = blocked;
      this.blockListeners.forEach((fn) => fn(blocked));
    }
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Call on user gesture (click / key / touch) to unlock audio and resume if active.
   */
  public unlockAudio() {
    this.initAudio();
    this.setBlockedState(false);

    if (this.audio) {
      this.audioReady = true;
      if (this.isPlaying && !this.isMutedState) {
        this.clearLoopTimeout();
        this.audio.currentTime = 0;
        this.audio.play().catch(() => {});
      }
    }
  }

  /**
   * Start playing the three-beep alert on repeat until stopAlert() is called.
   */
  public startAlert() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.initAudio();
    this.notifyListeners(true);
    this.playOnce();
  }

  /**
   * Stop the alert immediately (e.g. when officer clicks Receive).
   */
  public stopAlert() {
    this.isPlaying = false;
    this.clearLoopTimeout();
    this.setBlockedState(false);

    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }

    this.notifyListeners(false);
  }

  /** Toggle mute state. Returns new muted boolean. */
  public toggleMute(): boolean {
    this.isMutedState = !this.isMutedState;
    if (this.audio) {
      this.audio.muted = this.isMutedState;
    }

    if (this.isMutedState) {
      this.clearLoopTimeout();
      if (this.audio) {
        this.audio.pause();
        this.audio.currentTime = 0;
      }
    } else if (this.isPlaying) {
      this.playOnce();
    }

    return this.isMutedState;
  }

  public setMute(muted: boolean) {
    this.isMutedState = muted;
    if (this.audio) this.audio.muted = muted;
  }

  public isMuted(): boolean {
    return this.isMutedState;
  }

  public isAlertActive(): boolean {
    return this.isPlaying;
  }

  public isBlocked(): boolean {
    return this.isAutoplayBlocked;
  }

  public subscribe(callback: (active: boolean) => void): () => void {
    this.listeners.add(callback);
    callback(this.isPlaying);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public subscribeBlocked(callback: (blocked: boolean) => void): () => void {
    this.blockListeners.add(callback);
    callback(this.isAutoplayBlocked);
    return () => {
      this.blockListeners.delete(callback);
    };
  }

  private notifyListeners(active: boolean) {
    this.listeners.forEach((fn) => fn(active));
  }
}

export const alertAudioService = new AlertAudioService();
