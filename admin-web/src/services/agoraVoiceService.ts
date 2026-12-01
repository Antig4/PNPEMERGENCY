import AgoraRTC, { IAgoraRTCClient, IAgoraRTCRemoteUser, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import { api } from './api';

export interface AgoraTokenResponse {
  success: boolean;
  enabled: boolean;
  mode: 'token' | 'app_id_only' | 'unconfigured';
  appId: string;
  channel: string;
  token: string | null;
  uid: number;
  peerRequiresChunks?: boolean;
}

/**
 * Agora RTC Voice Service for Station Web (Admin Command Center).
 * Handles joining the shared call channel, publishing microphone audio with
 * built-in AEC/ANS/AGC, and subscribing to remote citizen/patrol audio tracks.
 */
class AgoraWebVoiceService {
  private client: IAgoraRTCClient | null = null;
  private localTrack: IMicrophoneAudioTrack | null = null;
  private isActive = false;
  private sessionSeq = 0;
  private remotePeerConnected = false;
  private micPublished = false;
  private blockedTracks: Set<IAgoraRTCRemoteUser> = new Set();
  private autoplayBound = false;

  private ensureAutoplayHandler(): void {
    if (this.autoplayBound) return;
    this.autoplayBound = true;

    AgoraRTC.onAutoplayFailed = () => {
      console.warn('[AgoraWeb] Browser blocked audio autoplay — waiting for user interaction.');
      const resumeAll = () => {
        if (this.client) {
          this.client.remoteUsers.forEach((u) => {
            try {
              u.audioTrack?.setVolume(100);
              u.audioTrack?.play();
            } catch (_) {}
          });
        }
        this.blockedTracks.forEach((u) => {
          try {
            u.audioTrack?.setVolume(100);
            u.audioTrack?.play();
          } catch (_) {}
        });
        this.blockedTracks.clear();
        window.removeEventListener('pointerdown', resumeAll);
        window.removeEventListener('keydown', resumeAll);
      };
      window.addEventListener('pointerdown', resumeAll, { once: true });
      window.addEventListener('keydown', resumeAll, { once: true });
    };
  }

  hasRemotePeer(): boolean {
    if (this.remotePeerConnected) return true;
    if (this.client && this.client.remoteUsers.length > 0) return true;
    return false;
  }

  hasLocalMic(): boolean {
    return this.micPublished;
  }

  async start(role: 'STATION' | 'PATROL' | 'CITIZEN' = 'STATION', channelName?: string): Promise<boolean> {
    await this.stop();

    const mySeq = ++this.sessionSeq;
    this.isActive = true;
    this.remotePeerConnected = false;
    this.micPublished = false;
    this.blockedTracks.clear();

    try {
      const qs = new URLSearchParams({ role });
      if (channelName) qs.set('channel', channelName);

      const res = await api.get<AgoraTokenResponse>(`/call/agora-token?${qs.toString()}`);
      const cfg = res.data;

      if (!this.isActive || mySeq !== this.sessionSeq) return false;
      if (!cfg?.enabled || !cfg.appId || !cfg.channel) {
        return false;
      }

      // If caller already signaled chunk-only mode (e.g. Expo Go), let modal run chunk bridge cleanly
      if (cfg.peerRequiresChunks) {
        console.log('[AgoraWeb] Peer requires chunk relay — skipping Agora for hybrid compatibility.');
        return false;
      }

      this.ensureAutoplayHandler();
      AgoraRTC.setLogLevel(3); // Warning & error only
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      this.client = client;

      const subscribeAndPlay = async (user: IAgoraRTCRemoteUser) => {
        if (!this.isActive || mySeq !== this.sessionSeq) return;
        try {
          this.remotePeerConnected = true;
          await client.subscribe(user, 'audio');
          if (user.audioTrack) {
            user.audioTrack.setVolume(100);
            this.blockedTracks.add(user);
            user.audioTrack.play();
            this.blockedTracks.delete(user);
            console.log(`[AgoraWeb] Playing remote audio from uid=${user.uid}`);
          }
        } catch (err) {
          console.warn('[AgoraWeb] Subscribe/play error:', err);
        }
      };

      client.on('user-joined', (user) => {
        this.remotePeerConnected = true;
        console.log(`[AgoraWeb] Remote peer joined uid=${user.uid}`);
      });

      client.on('user-published', async (user, mediaType) => {
        if (mediaType === 'audio') {
          await subscribeAndPlay(user);
        }
      });

      client.on('user-unpublished', (user, mediaType) => {
        if (mediaType === 'audio') {
          try {
            user.audioTrack?.stop();
          } catch (_) {}
          this.blockedTracks.delete(user);
        }
      });

      await client.join(cfg.appId, cfg.channel, cfg.token || null, cfg.uid || null);

      if (!this.isActive || mySeq !== this.sessionSeq) {
        await this.stop();
        return false;
      }

      api.post('/call/transport', { role, transport: 'agora' }).catch(() => {});

      // Subscribe to any remote peers that joined/published just before join() resolved
      for (const remoteUser of client.remoteUsers) {
        this.remotePeerConnected = true;
        if (remoteUser.hasAudio) {
          await subscribeAndPlay(remoteUser);
        }
      }

      // Capture & publish local microphone audio cleanly without aborting receive on mic failure
      try {
        const micTrack = await AgoraRTC.createMicrophoneAudioTrack({
          AEC: true,
          ANS: true,
          AGC: true,
        });

        if (!this.isActive || mySeq !== this.sessionSeq) {
          try { micTrack.stop(); micTrack.close(); } catch (_) {}
          await this.stop();
          return false;
        }

        this.localTrack = micTrack;
        await client.publish([micTrack]);
        this.micPublished = true;
      } catch (micErr) {
        console.warn('[AgoraWeb] Mic capture/publish failed (still receiving remote audio):', micErr);
      }

      console.log(`[AgoraWeb] Joined channel="${cfg.channel}" uid=${cfg.uid} micPublished=${this.micPublished}`);
      return true;
    } catch (err) {
      console.warn('[AgoraWeb] Failed to start Agora RTC, falling back if available:', err);
      await this.stop();
      return false;
    }
  }

  async setMute(muted: boolean): Promise<void> {
    if (this.localTrack) {
      try {
        await this.localTrack.setEnabled(!muted);
      } catch (err) {
        console.warn('[AgoraWeb] setMute error:', err);
      }
    }
  }

  async stop(): Promise<void> {
    this.isActive = false;
    this.sessionSeq++;
    this.remotePeerConnected = false;
    this.micPublished = false;
    this.blockedTracks.clear();

    const track = this.localTrack;
    this.localTrack = null;
    if (track) {
      try {
        await track.setEnabled(false);
      } catch (_) {}
      try {
        track.stop();
        track.close();
      } catch (_) {}
    }

    const client = this.client;
    this.client = null;
    if (client) {
      try {
        client.removeAllListeners();
        await client.leave();
      } catch (_) {}
    }
  }
}

export const agoraVoiceService = new AgoraWebVoiceService();
