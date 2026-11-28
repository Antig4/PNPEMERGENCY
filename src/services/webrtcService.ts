/**
 * PNP EmergencyLink - WebRTC Voice Service
 *
 * Real-time peer-to-peer audio for BROWSER users (Chrome/Safari).
 * Uses direct fetch() calls (NOT api.request) to avoid the api.ts
 * timeout wrapper that was killing signaling requests.
 *
 * Platform support:
 *   - Web (browser): Full WebRTC via RTCPeerConnection ✅
 *   - Native Expo Go: Not supported here — see audioStreamService.ts
 */

import { Platform } from 'react-native';
import { API_BASE_URL } from './api';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/** Direct fetch to backend bypassing api.ts timeout wrapper. */
async function signalFetch(path: string, opts?: RequestInit): Promise<any> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...opts,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...((opts?.headers as any) || {}) },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return res.json();
  } catch (_) {
    return null;
  }
}

class WebRTCService {
  private pc: any = null;
  private localStream: any = null;
  private remoteAudioEl: any = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private myRole: 'offerer' | 'answerer' = 'offerer';
  private isActive = false;
  private hasSetRemoteDesc = false;
  private pollAttempts = 0;
  private readonly MAX_POLL_ATTEMPTS = 60; // 36 seconds at 600ms

  isSupported(): boolean {
    if (Platform.OS !== 'web') return false;
    if (typeof window === 'undefined') return false;
    return (
      'RTCPeerConnection' in window &&
      typeof (navigator as any).mediaDevices?.getUserMedia === 'function'
    );
  }

  /** Officer (browser) starts as WebRTC offerer when CONNECTED received. */
  async startAsOfferer(): Promise<void> {
    if (!this.isSupported()) return;
    await this.stop();
    this.myRole = 'offerer';
    this.isActive = true;
    this.hasSetRemoteDesc = false;
    this.pollAttempts = 0;
    try {
      await this._initMedia();
      this._ensurePC();
      const offer = await this.pc.createOffer({ offerToReceiveAudio: true });
      await this.pc.setLocalDescription(offer);
      await signalFetch('/call/webrtc-signal', {
        method: 'POST',
        body: JSON.stringify({ type: 'offer', sdp: offer.sdp }),
      });
      this._startPolling();
    } catch (e: any) {
      console.warn('[WebRTC] startAsOfferer failed:', e?.message || e);
      this.isActive = false;
    }
  }

  /** Citizen (browser) starts as WebRTC answerer when they accept the call. */
  async startAsAnswerer(): Promise<void> {
    if (!this.isSupported()) return;
    await this.stop();
    this.myRole = 'answerer';
    this.isActive = true;
    this.hasSetRemoteDesc = false;
    this.pollAttempts = 0;
    try {
      await this._initMedia();
      this._startPolling();
    } catch (e: any) {
      console.warn('[WebRTC] startAsAnswerer failed:', e?.message || e);
      this.isActive = false;
    }
  }

  /** Stop all WebRTC resources and clear server-side signals. */
  async stop(): Promise<void> {
    this.isActive = false;
    this._stopPolling();
    try { this.localStream?.getTracks().forEach((t: any) => t.stop()); } catch (_) {}
    try { this.pc?.close(); } catch (_) {}
    try {
      if (this.remoteAudioEl) {
        this.remoteAudioEl.pause();
        this.remoteAudioEl.srcObject = null;
        this.remoteAudioEl.remove?.();
      }
    } catch (_) {}
    this.pc = null;
    this.localStream = null;
    this.remoteAudioEl = null;
    this.hasSetRemoteDesc = false;
    signalFetch('/call/webrtc-clear', { method: 'POST' }).catch(() => {});
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private async _initMedia(): Promise<void> {
    if (this.localStream) return;
    this.localStream = await (navigator as any).mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  }

  private _ensurePC(): void {
    if (this.pc) return;
    this.pc = new (window as any).RTCPeerConnection({ iceServers: ICE_SERVERS });
    if (this.localStream) {
      this.localStream.getTracks().forEach((track: any) => {
        this.pc.addTrack(track, this.localStream);
      });
    }
    this.pc.ontrack = (event: any) => {
      if (!this.remoteAudioEl) {
        this.remoteAudioEl = document.createElement('audio');
        this.remoteAudioEl.autoplay = true;
        this.remoteAudioEl.setAttribute('playsinline', 'true');
        document.body.appendChild(this.remoteAudioEl);
      }
      if (event.streams?.[0]) {
        this.remoteAudioEl.srcObject = event.streams[0];
        this.remoteAudioEl.play().catch(() => {});
      }
    };
    this.pc.onicecandidate = (event: any) => {
      if (!event.candidate || !this.isActive) return;
      const type = this.myRole === 'offerer' ? 'offer_ice' : 'answer_ice';
      signalFetch('/call/webrtc-signal', {
        method: 'POST',
        body: JSON.stringify({ type, candidate: event.candidate.toJSON() }),
      }).catch(() => {});
    };
    this.pc.onconnectionstatechange = () => {
      if (this.pc?.connectionState === 'connected') {
        console.log('[WebRTC] Peer connected - audio active!');
        this._stopPolling();
      }
    };
  }

  private _startPolling(): void {
    this._stopPolling();
    this.pollAttempts = 0;
    this.pollTimer = setInterval(() => this._poll(), 600);
  }

  private _stopPolling(): void {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
  }

  private async _poll(): Promise<void> {
    if (!this.isActive) { this._stopPolling(); return; }
    this.pollAttempts++;
    if (this.pollAttempts > this.MAX_POLL_ATTEMPTS && !this.hasSetRemoteDesc) {
      console.log('[WebRTC] Timed out waiting for peer (remote may be on native Expo Go)');
      this._stopPolling();
      return;
    }
    try {
      const res = await signalFetch('/call/webrtc-signal?role=' + this.myRole);
      if (!res?.success || !res.data?.length) return;
      for (const signal of res.data) {
        await this._processSignal(signal);
      }
    } catch (_) {}
  }

  private async _processSignal(signal: any): Promise<void> {
    if (!this.isActive) return;
    try {
      if (this.myRole === 'offerer') {
        if (signal.type === 'answer' && !this.hasSetRemoteDesc && this.pc) {
          await this.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
          this.hasSetRemoteDesc = true;
          console.log('[WebRTC] Officer: answer received, audio starting');
        } else if (signal.type === 'answer_ice' && this.pc && this.hasSetRemoteDesc) {
          await this.pc.addIceCandidate(new (window as any).RTCIceCandidate(signal.candidate));
        }
      } else {
        if (signal.type === 'offer' && !this.hasSetRemoteDesc) {
          this._ensurePC();
          await this.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
          this.hasSetRemoteDesc = true;
          const answer = await this.pc.createAnswer();
          await this.pc.setLocalDescription(answer);
          await signalFetch('/call/webrtc-signal', {
            method: 'POST',
            body: JSON.stringify({ type: 'answer', sdp: answer.sdp }),
          });
          console.log('[WebRTC] Citizen: answer sent, audio starting');
        } else if (signal.type === 'offer_ice' && this.pc && this.hasSetRemoteDesc) {
          await this.pc.addIceCandidate(new (window as any).RTCIceCandidate(signal.candidate));
        }
      }
    } catch (e: any) {
      console.warn('[WebRTC] processSignal error:', e?.message || e);
    }
  }
}

export const webrtcService = new WebRTCService();
