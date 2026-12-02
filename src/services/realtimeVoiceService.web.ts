/**
 * PNP EmergencyLink - Real-Time Voice Service (Web Implementation)
 *
 * Runs exclusively in Web browsers (Chrome, Safari, Edge, Firefox).
 * Uses browser-native WebRTC and HTML5 MediaRecorder/Audio.
 * Contains ZERO native dependencies (completely avoids expo-audio bundling on Web).
 */

import AgoraRTC, { IAgoraRTCClient, IAgoraRTCRemoteUser, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import { API_BASE_URL } from './api';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

class RealtimeVoiceServiceWeb {
  private isActive = false;
  private myRole: 'PATROL' | 'CITIZEN' = 'PATROL';
  private targetRole: 'PATROL' | 'CITIZEN' = 'CITIZEN';
  private isOfferer = false;
  private isMuted = false;

  // WebRTC
  private pc: any = null;
  private localStream: any = null;
  private remoteAudioEl: any = null;
  private pendingCandidates: any[] = [];
  private hasSetRemoteDesc = false;
  private webrtcConnected = false;
  private webrtcPollTimer: any = null;

  // MediaRecorder for relaying to native mobile peers
  private webMediaRecorder: any = null;
  private webChunkSeq = 0;
  private webRecordLoopTimer: any = null;

  // Server voice chunks polling & playback
  private pollVoiceTimer: any = null;
  private lastReceivedSeq = 0;
  private playbackQueue: Array<{ seq: number; fileUrl: string | null; dataUrl: string | null; relativeUrl?: string }> = [];
  private isPlayingQueue = false;

  // Agora RTC Web state
  private agoraClient: IAgoraRTCClient | null = null;
  private agoraTrack: IMicrophoneAudioTrack | null = null;
  private sessionSeq = 0;
  private hasRemoteAgoraUser = false;
  private peerWatchTimer: any = null;
  private autoplayBound = false;
  private activeTransport: 'agora' | 'chunks' | null = null;

  getActiveTransport(): 'agora' | 'chunks' | null {
    return this.activeTransport;
  }

  private reportTransport(role: 'PATROL' | 'CITIZEN', transport: 'agora' | 'chunks'): void {
    fetch(`${API_BASE_URL}/call/transport`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, transport }),
    }).catch(() => {});
  }

  private ensureAutoplayHandler(): void {
    if (this.autoplayBound || typeof window === 'undefined') return;
    this.autoplayBound = true;
    AgoraRTC.onAutoplayFailed = () => {
      const resumeAll = () => {
        if (this.agoraClient) {
          this.agoraClient.remoteUsers.forEach((u: IAgoraRTCRemoteUser) => {
            try {
              u.audioTrack?.setVolume(100);
              u.audioTrack?.play();
            } catch (_) {}
          });
        }
        window.removeEventListener('pointerdown', resumeAll);
        window.removeEventListener('keydown', resumeAll);
      };
      window.addEventListener('pointerdown', resumeAll, { once: true });
      window.addEventListener('keydown', resumeAll, { once: true });
    };
  }

  async start(myRole: 'PATROL' | 'CITIZEN', isInitiator: boolean = true, channelName?: string): Promise<void> {
    await this.stop();

    const mySession = ++this.sessionSeq;
    this.isActive = true;
    this.myRole = myRole;
    this.targetRole = myRole === 'PATROL' ? 'CITIZEN' : 'PATROL';
    this.isOfferer = isInitiator;
    this.isMuted = false;
    this.hasRemoteAgoraUser = false;
    this.webrtcConnected = false;
    this.hasSetRemoteDesc = false;
    this.pendingCandidates = [];
    this.webChunkSeq = 0;       // Reset seq counter for fresh call session
    this.lastReceivedSeq = 0;
    this.playbackQueue = [];
    this.isPlayingQueue = false;

    console.log(`[RealtimeVoice-Web] Starting session. Role: ${myRole}, Initiator: ${isInitiator}, channel=${channelName || 'auto'}`);

    const agoraStarted = await this.startAgoraWeb(myRole, mySession, channelName);
    if (agoraStarted) {
      this.activeTransport = 'agora';
      this.startPeerTransportWatcher(myRole, mySession);
      return;
    }

    if (!this.isActive || mySession !== this.sessionSeq) {
      return;
    }

    this.activeTransport = 'chunks';
    this.reportTransport(myRole, 'chunks');
    await this.startMedia();
    if (!this.isActive || mySession !== this.sessionSeq) return;
    this.startVoiceChunksPolling(mySession);
  }

  private async teardownAgoraWeb(): Promise<void> {
    if (this.peerWatchTimer) {
      clearInterval(this.peerWatchTimer);
      this.peerWatchTimer = null;
    }
    this.hasRemoteAgoraUser = false;
    if (this.agoraTrack) {
      const t = this.agoraTrack;
      this.agoraTrack = null;
      try { await t.setEnabled(false); } catch (_) {}
      try { t.stop(); t.close(); } catch (_) {}
    }

    if (this.agoraClient) {
      const c = this.agoraClient;
      this.agoraClient = null;
      try {
        c.removeAllListeners();
        await c.leave();
      } catch (_) {}
    }
  }

  private startPeerTransportWatcher(myRole: 'PATROL' | 'CITIZEN', mySession: number): void {
    if (this.peerWatchTimer) {
      clearInterval(this.peerWatchTimer);
      this.peerWatchTimer = null;
    }
    let checks = 0;
    this.peerWatchTimer = setInterval(async () => {
      if (!this.isActive || mySession !== this.sessionSeq || this.hasRemoteAgoraUser) {
        clearInterval(this.peerWatchTimer);
        this.peerWatchTimer = null;
        return;
      }
      checks++;
      if (checks > 20) {
        clearInterval(this.peerWatchTimer);
        this.peerWatchTimer = null;
        return;
      }
      try {
        const res = await fetch(`${API_BASE_URL}/call/transport?role=${myRole}`);
        if (!res.ok) return;
        const json = await res.json();
        if (!this.isActive || mySession !== this.sessionSeq || this.hasRemoteAgoraUser) return;

        if (json?.peer_requires_chunks) {
          console.log('[RealtimeVoice-Web] Peer requires chunk relay — switching cleanly.');
          await this.teardownAgoraWeb();
          if (!this.isActive || mySession !== this.sessionSeq) return;
          this.activeTransport = 'chunks';
          this.reportTransport(myRole, 'chunks');
          await this.startMedia();
          if (this.isActive && mySession === this.sessionSeq) {
            this.startVoiceChunksPolling(mySession);
          }
        }
      } catch (_) {}
    }, 1500);
  }

  private async startAgoraWeb(myRole: 'PATROL' | 'CITIZEN', mySession: number, channelName?: string): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      const qs = new URLSearchParams({ role: myRole });
      if (channelName) qs.set('channel', channelName);
      const res = await fetch(`${API_BASE_URL}/call/agora-token?${qs.toString()}`);
      if (!res.ok) return false;
      const cfg = await res.json();
      if (!cfg?.enabled || !cfg?.appId || !cfg?.channel) return false;
      if (cfg.peerRequiresChunks) return false;
      if (!this.isActive || mySession !== this.sessionSeq) return false;

      this.ensureAutoplayHandler();
      AgoraRTC.setLogLevel(3);
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      this.agoraClient = client;

      const subscribeAndPlay = async (user: IAgoraRTCRemoteUser) => {
        if (!this.isActive || mySession !== this.sessionSeq) return;
        try {
          this.hasRemoteAgoraUser = true;
          await client.subscribe(user, 'audio');
          if (user.audioTrack) {
            user.audioTrack.setVolume(100);
            user.audioTrack.play();
          }
        } catch (e) {
          console.warn('[AgoraWeb-Mobile] Subscribe/play error:', e);
        }
      };

      client.on('user-joined', () => {
        this.hasRemoteAgoraUser = true;
      });

      client.on('user-published', async (user, mediaType) => {
        if (mediaType === 'audio') {
          await subscribeAndPlay(user);
        }
      });

      client.on('user-unpublished', (user, mediaType) => {
        if (mediaType === 'audio') {
          try { user.audioTrack?.stop(); } catch (_) {}
        }
      });

      await client.join(cfg.appId, cfg.channel, cfg.token || null, cfg.uid || null);
      if (!this.isActive || mySession !== this.sessionSeq) {
        await this.teardownAgoraWeb();
        return false;
      }

      this.reportTransport(myRole, 'agora');

      for (const remoteUser of client.remoteUsers) {
        this.hasRemoteAgoraUser = true;
        if (remoteUser.hasAudio) {
          await subscribeAndPlay(remoteUser);
        }
      }

      try {
        const track = await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true });
        if (!this.isActive || mySession !== this.sessionSeq) {
          try { track.stop(); track.close(); } catch (_) {}
          await this.teardownAgoraWeb();
          return false;
        }
        this.agoraTrack = track;
        await client.publish([track]);
      } catch (micErr) {
        console.warn('[AgoraWeb-Mobile] Mic capture/publish failed (still receiving remote audio):', micErr);
      }

      console.log(`[AgoraWeb-Mobile] Joined channel="${cfg.channel}" uid=${cfg.uid}`);
      return true;
    } catch (e) {
      console.warn('[AgoraWeb-Mobile] Setup failed, falling back:', e);
      await this.teardownAgoraWeb();
      return false;
    }
  }

  async stop(): Promise<void> {
    this.isActive = false;
    this.activeTransport = null;
    this.sessionSeq++;
    this.webrtcConnected = false;

    await this.teardownAgoraWeb();

    if (this.webrtcPollTimer) { clearInterval(this.webrtcPollTimer); this.webrtcPollTimer = null; }
    if (this.pollVoiceTimer) { clearInterval(this.pollVoiceTimer); this.pollVoiceTimer = null; }
    if (this.webRecordLoopTimer) { clearTimeout(this.webRecordLoopTimer); this.webRecordLoopTimer = null; }

    if (this.webMediaRecorder) {
      try {
        if (this.webMediaRecorder.state !== 'inactive') this.webMediaRecorder.stop();
      } catch (_) {}
      this.webMediaRecorder = null;
    }

    if (this.localStream) {
      try {
        this.localStream.getTracks().forEach((track: any) => track.stop());
      } catch (_) {}
      this.localStream = null;
    }

    if (this.pc) {
      try { this.pc.close(); } catch (_) {}
      this.pc = null;
    }

    if (this.remoteAudioEl) {
      try {
        this.remoteAudioEl.pause();
        this.remoteAudioEl.srcObject = null;
        this.remoteAudioEl.remove?.();
      } catch (_) {}
      this.remoteAudioEl = null;
    }

    this.playbackQueue = [];

    try {
      fetch(`${API_BASE_URL}/call/webrtc-clear`, { method: 'POST' }).catch(() => {});
    } catch (_) {}

    console.log('[RealtimeVoice-Web] Session stopped.');
  }

  private async startMedia(): Promise<void> {
    if (typeof window === 'undefined') return;

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        await this.initWebRTC();
        this.startMediaRecorderLoop();
      }
    } catch (e: any) {
      console.warn('[RealtimeVoice-Web] Microphone error:', e?.message || e);
    }
  }

  private async initWebRTC(): Promise<void> {
    const RTCPC = (window as any).RTCPeerConnection || (window as any).webkitRTCPeerConnection;
    if (!RTCPC) return;

    this.pc = new RTCPC({ iceServers: ICE_SERVERS });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track: any) => {
        this.pc.addTrack(track, this.localStream);
      });
    }

    this.pc.ontrack = (event: any) => {
      console.log('[RealtimeVoice-Web] WebRTC remote track received!');
      this.webrtcConnected = true;
      if (!this.remoteAudioEl) {
        this.remoteAudioEl = document.createElement('audio');
        this.remoteAudioEl.autoplay = true;
        this.remoteAudioEl.setAttribute('playsinline', 'true');
        document.body.appendChild(this.remoteAudioEl);
      }
      if (event.streams && event.streams[0]) {
        this.remoteAudioEl.srcObject = event.streams[0];
        this.remoteAudioEl.play().catch(() => {});
      }
    };

    this.pc.onicecandidate = (event: any) => {
      if (!event.candidate || !this.isActive) return;
      const type = this.isOfferer ? 'offer_ice' : 'answer_ice';
      fetch(`${API_BASE_URL}/call/webrtc-signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, candidate: event.candidate.toJSON() }),
      }).catch(() => {});
    };

    this.pc.onconnectionstatechange = () => {
      if (this.pc.connectionState === 'connected') {
        this.webrtcConnected = true;
      }
    };

    if (this.isOfferer) {
      try {
        const offer = await this.pc.createOffer({ offerToReceiveAudio: true });
        await this.pc.setLocalDescription(offer);
        await fetch(`${API_BASE_URL}/call/webrtc-signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'offer', sdp: offer.sdp }),
        });
      } catch (e) {
        console.warn('[RealtimeVoice-Web] createOffer error:', e);
      }
    }

    this.webrtcPollTimer = setInterval(() => this.pollWebRTCSignals(), 400);
  }

  private async pollWebRTCSignals(): Promise<void> {
    if (!this.isActive || !this.pc) return;
    try {
      const role = this.isOfferer ? 'offerer' : 'answerer';
      const res = await fetch(`${API_BASE_URL}/call/webrtc-signal?role=${role}`);
      if (!res.ok) return;
      const json = await res.json();
      if (!json?.success || !Array.isArray(json.data) || json.data.length === 0) return;

      for (const sig of json.data) {
        if (this.isOfferer) {
          if (sig.type === 'answer' && !this.hasSetRemoteDesc) {
            await this.pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
            this.hasSetRemoteDesc = true;
            this.pendingCandidates.forEach(async (c) => {
              try { await this.pc.addIceCandidate(new (window as any).RTCIceCandidate(c)); } catch (_) {}
            });
            this.pendingCandidates = [];
          } else if (sig.type === 'answer_ice') {
            if (this.hasSetRemoteDesc) {
              await this.pc.addIceCandidate(new (window as any).RTCIceCandidate(sig.candidate));
            } else {
              this.pendingCandidates.push(sig.candidate);
            }
          }
        } else {
          if (sig.type === 'offer' && !this.hasSetRemoteDesc) {
            await this.pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
            this.hasSetRemoteDesc = true;
            this.pendingCandidates.forEach(async (c) => {
              try { await this.pc.addIceCandidate(new (window as any).RTCIceCandidate(c)); } catch (_) {}
            });
            this.pendingCandidates = [];
            const answer = await this.pc.createAnswer();
            await this.pc.setLocalDescription(answer);
            await fetch(`${API_BASE_URL}/call/webrtc-signal`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'answer', sdp: answer.sdp }),
            });
          } else if (sig.type === 'offer_ice') {
            if (this.hasSetRemoteDesc) {
              await this.pc.addIceCandidate(new (window as any).RTCIceCandidate(sig.candidate));
            } else {
              this.pendingCandidates.push(sig.candidate);
            }
          }
        }
      }
    } catch (_) {}
  }

  private startMediaRecorderLoop(): void {
    if (!this.isActive || !this.localStream || typeof window === 'undefined') return;
    const MediaRec = (window as any).MediaRecorder;
    if (!MediaRec) return;

    const recordCycle = () => {
      if (!this.isActive || !this.localStream) return;

      // Always record for server relay — mobile peers need this even when WebRTC is connected
      try {
        const mimeType = MediaRec.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : (MediaRec.isTypeSupported('audio/webm') ? 'audio/webm' : '');

        const rec = mimeType ? new MediaRec(this.localStream, { mimeType }) : new MediaRec(this.localStream);
        const chunks: Blob[] = [];

        rec.ondataavailable = (e: any) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        rec.onstop = async () => {
          if (chunks.length > 0 && this.isActive && !this.isMuted) {
            const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
            this.webChunkSeq++;
            const formData = new FormData();
            formData.append('audio', blob, 'chunk.webm');
            formData.append('role', this.myRole);
            formData.append('seq', String(this.webChunkSeq));
            formData.append('timestamp', String(Date.now()));

            try {
              fetch(`${API_BASE_URL}/call/voice-chunk`, { method: 'POST', body: formData }).catch(() => {});
            } catch (_) {}
          }
          if (this.isActive) {
            this.webRecordLoopTimer = setTimeout(recordCycle, 30);
          }
        };

        rec.start();
        setTimeout(() => {
          try {
            if (rec.state === 'recording') rec.stop();
          } catch (_) {}
        }, 800);

      } catch (e) {
        if (this.isActive) this.webRecordLoopTimer = setTimeout(recordCycle, 1000);
      }
    };

    recordCycle();
  }

  private startVoiceChunksPolling(mySession: number): void {
    if (this.pollVoiceTimer) clearInterval(this.pollVoiceTimer);

    this.pollVoiceTimer = setInterval(async () => {
      if (!this.isActive || mySession !== this.sessionSeq) {
        clearInterval(this.pollVoiceTimer);
        this.pollVoiceTimer = null;
        return;
      }
      // NOTE: We always poll even if WebRTC is connected — mobile (Expo Go) peers
      // use the server relay and their audio must be received here.

      try {
        const res = await fetch(
          `${API_BASE_URL}/call/voice-chunks?role=${this.myRole}&after=${this.lastReceivedSeq}`
        );
        if (!res.ok) return;
        const json = await res.json();
        if (!this.isActive || mySession !== this.sessionSeq) return;

        // If server reports no active call, auto-terminate this voice session
        if (json?.call_active === false) {
          this.stop();
          return;
        }

        if (!json?.success || !Array.isArray(json.chunks) || json.chunks.length === 0) return;

        for (const chunk of json.chunks) {
          if (chunk.seq > this.lastReceivedSeq) {
            this.lastReceivedSeq = chunk.seq;
            this.playbackQueue.push(chunk);
          }
        }

        this.drainPlaybackQueue(mySession);
      } catch (_) {}
    }, 1200);
  }

  private async drainPlaybackQueue(mySession: number): Promise<void> {
    if (this.isPlayingQueue || this.playbackQueue.length === 0 || !this.isActive || mySession !== this.sessionSeq) return;
    this.isPlayingQueue = true;

    const host = API_BASE_URL.replace(/\/api\/?$/, '');

    while (this.playbackQueue.length > 0 && this.isActive && mySession === this.sessionSeq) {
      const chunk = this.playbackQueue.shift()!;
      try {
        // Prefer dataUrl (embedded base64), then relativeUrl, then fileUrl
        const audioSrc = (chunk as any).dataUrl
          || ((chunk as any).relativeUrl ? `${host}${(chunk as any).relativeUrl}` : (chunk as any).fileUrl);

        if (audioSrc && this.isActive) {
          // Unlock AudioContext if suspended (browser autoplay policy)
          try {
            const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
            if (AudioCtx) {
              const ctx = new AudioCtx();
              if (ctx.state === 'suspended') await ctx.resume();
              ctx.close().catch(() => {});
            }
          } catch (_) {}

          const sound = new Audio(audioSrc);
          sound.volume = 1.0;
          sound.muted = false;
          sound.setAttribute('playsinline', 'true');

          // Wait for playback to complete (or timeout after 3s)
          await new Promise<void>((resolve) => {
            const timeout = setTimeout(() => {
              sound.pause();
              resolve();
            }, 3000);

            sound.onended = () => {
              clearTimeout(timeout);
              resolve();
            };

            sound.onerror = (e) => {
              clearTimeout(timeout);
              console.warn('[RealtimeVoice-Web] Audio play error:', e);
              resolve();
            };

            sound.play().catch((err) => {
              console.warn('[RealtimeVoice-Web] play() blocked:', err?.message || err);
              clearTimeout(timeout);
              resolve();
            });
          });
        }
      } catch (_) {}
    }

    this.isPlayingQueue = false;
  }

  setMute(muted: boolean): void {
    this.isMuted = muted;
    if (this.agoraTrack) {
      this.agoraTrack.setEnabled(!muted).catch(() => {});
    }
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track: any) => {
        track.enabled = !muted;
      });
    }
  }

  getMute(): boolean {
    return this.isMuted;
  }
}

export const realtimeVoiceService = new RealtimeVoiceServiceWeb();
