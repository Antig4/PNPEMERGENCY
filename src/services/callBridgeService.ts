import { api } from './api';
import { callAudioService } from './callAudioService';
import { realtimeVoiceService } from './realtimeVoiceService';

export type CallRole = 'STATION' | 'PATROL' | 'CITIZEN';

export interface CallBridgeEvent {
  status: 'INCOMING' | 'RINGING' | 'CONNECTED' | 'ENDED';
  callerName: string;
  callerNumber: string;
  role: CallRole;
  initiatorRole?: 'PATROL_OFFICER' | 'CITIZEN';
  incidentId?: string;
  channelName?: string;
  timestamp?: number;
}

type CallEventListener = (event: CallBridgeEvent) => void;

class CallBridgeService {
  private listeners: Set<CallEventListener> = new Set();
  private currentCall: CallBridgeEvent | null = null;
  private channel: any = null;
  private serverSyncInterval: any = null;
  private isServerSyncing: boolean = false;
  private lastCallJSON: string = '';
  /** Timestamp of the last local user action (startCall/acceptCall/endCall).
   *  Provides a protection window against race conditions. */
  private lastLocalActionTime: number = 0;
  private activeRole: 'PATROL' | 'CITIZEN' | null = null;
  private isCallInitiator: boolean = false;
  /** Guards against double-starting voice (e.g. acceptCall + server sync loop both fire CONNECTED) */
  private voiceStarted: boolean = false;

  constructor() {
    // 1. Web browser local optimizations (BroadcastChannel, localStorage)
    const isWeb =
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function' &&
      typeof localStorage !== 'undefined';

    if (isWeb) {
      if ('BroadcastChannel' in window) {
        try {
          this.channel = new BroadcastChannel('pnp_emergency_call_channel');
          this.channel.onmessage = (event: MessageEvent) => {
            if (event.data) {
              this.handleIncomingEvent(event.data);
            }
          };
        } catch (e) {
          console.warn('[CallBridgeService] BroadcastChannel error:', e);
        }
      }

      window.addEventListener('storage', (e: StorageEvent) => {
        if (e.key === 'pnp_active_call_event') {
          if (e.newValue) {
            try {
              const parsed = JSON.parse(e.newValue);
              this.handleIncomingEvent(parsed);
            } catch (err) {}
          } else {
            this.handleIncomingEvent({
              status: 'ENDED',
              callerName: '',
              callerNumber: '',
              role: 'CITIZEN',
            });
          }
        }
      });
    }

    // 2. Cross-Device Server Signaling Loop (Web & Mobile)
    this.startServerSignalingSync();
  }

  private startServerSignalingSync() {
    if (this.serverSyncInterval) clearInterval(this.serverSyncInterval);

    // Adaptive polling: 1200ms during an active call, 3500ms when idle
    const runSync = async () => {
      if (this.isServerSyncing) return;

      // When tab is hidden and no call is ringing/connected, throttle sync to save backend threads
      if (typeof document !== 'undefined' && document.hidden && (!this.currentCall || this.currentCall.status === 'ENDED')) {
        return;
      }

      this.isServerSyncing = true;

      try {
        const res = await api.request<{ success: boolean; data: any }>('/call/signal');
        if (res && res.success) {
          const serverCall = res.data;

          if (serverCall && serverCall.status) {
            const mappedEvent: CallBridgeEvent = {
              status: serverCall.status,
              callerName: serverCall.callerName || '',
              callerNumber: serverCall.callerNumber || '',
              role: serverCall.role || 'PATROL',
              initiatorRole: serverCall.initiatorRole || 'PATROL_OFFICER',
              incidentId: serverCall.incidentId,
              channelName: serverCall.channelName || serverCall.channel_name,
              timestamp: serverCall.timestamp || Date.now(),
            };

            // === ROLE GUARD ===
            // Calls where role === 'STATION' are directed to the web station desk.
            // A native client should ONLY process a STATION call if this client was the one
            // who INITIATED the call (i.e. Citizen calling the Station desk).
            // If this client did NOT initiate the station call (e.g. an on-duty Patrol Officer),
            // completely ignore it so the officer's device never rings or intercepts the station call.
            if (mappedEvent.role === 'STATION' && !this.isCallInitiator) {
              this.isServerSyncing = false;
              return;
            }

            const previousStatus = this.currentCall?.status;
            const statusChanged = !this.currentCall || previousStatus !== mappedEvent.status;

            if (statusChanged) {
              this.currentCall = mappedEvent;
              const msSinceLocalAction = Date.now() - this.lastLocalActionTime;
              const isRemoteEvent = msSinceLocalAction > 800;

              if (mappedEvent.status === 'RINGING') {
                if (isRemoteEvent && !this.isCallInitiator) {
                  // We received an incoming call from a remote caller.
                  // Only play incoming telephone ring audio if we are the intended recipient
                  // (never for STATION desk calls on native).
                  if (mappedEvent.role !== 'STATION') {
                    callAudioService.startRinging(false);
                  }
                }
              } else if (mappedEvent.status === 'CONNECTED') {
                callAudioService.startConnected();
                // Only start voice if not already running — prevents double-start
                // race condition between acceptCall() and server sync loop.
                if (!this.voiceStarted) {
                  this.voiceStarted = true;
                  // Determine our role deterministically
                  let roleToUse: 'PATROL' | 'CITIZEN';
                  if (this.activeRole) {
                    roleToUse = this.activeRole;
                  } else {
                    const isPatrolEnvironment =
                      (typeof window !== 'undefined' && window.location?.pathname?.includes('/patrol')) ||
                      (mappedEvent.initiatorRole === 'PATROL_OFFICER' && this.isCallInitiator);
                    roleToUse = isPatrolEnvironment
                      ? 'PATROL'
                      : (mappedEvent.initiatorRole === 'PATROL_OFFICER' ? 'CITIZEN' : 'PATROL');
                  }
                  this.activeRole = roleToUse;
                  realtimeVoiceService.start(roleToUse, this.isCallInitiator, mappedEvent.channelName).catch(() => {});
                }
              } else if (mappedEvent.status === 'ENDED') {
                this.voiceStarted = false;
                this.activeRole = null;
                this.isCallInitiator = false;
                callAudioService.playEnded();
                realtimeVoiceService.stop().catch(() => {});
              }

              this.notifyListeners(mappedEvent);
            }
          } else {
            // Server has no active call session.
            const msSinceLocalAction = Date.now() - this.lastLocalActionTime;
            if (msSinceLocalAction < 12000 && this.currentCall) {
              this.isServerSyncing = false;
              return;
            }

            if (this.currentCall || this.voiceStarted) {
              const endedEvt: CallBridgeEvent = {
                status: 'ENDED',
                callerName: '',
                callerNumber: '',
                role: 'CITIZEN',
                timestamp: Date.now(),
              };
              this.currentCall = null;
              this.voiceStarted = false;
              this.activeRole = null;
              this.isCallInitiator = false;
              callAudioService.stopAll();
              realtimeVoiceService.stop().catch(() => {});
              this.notifyListeners(endedEvt);
            }
          }
        }
      } catch (_) {
        // Silent catch for network jitter
      } finally {
        this.isServerSyncing = false;
      }
    };

    // Poll every 3500ms when idle to avoid saturating development PHP server
    this.serverSyncInterval = setInterval(runSync, 3500);
  }

  private handleIncomingEvent(evt: CallBridgeEvent) {
    const previousStatus = this.currentCall?.status;
    const statusChanged = !this.currentCall || previousStatus !== evt.status;

    if (evt.status === 'ENDED') {
      this.currentCall = null;
      callAudioService.playEnded();
      realtimeVoiceService.stop().catch(() => {});
    } else {
      this.currentCall = evt;
    }

    if (statusChanged) {
      if (evt.status === 'RINGING') {
        callAudioService.startRinging(false);
      } else if (evt.status === 'CONNECTED') {
        callAudioService.startConnected();
        // Only start voice if not already running
        if (!this.voiceStarted) {
          this.voiceStarted = true;
          const roleToUse = this.activeRole ?? (evt.initiatorRole === 'PATROL_OFFICER' ? 'CITIZEN' : 'PATROL');
          this.activeRole = roleToUse;
          realtimeVoiceService.start(roleToUse, this.isCallInitiator, evt.channelName).catch(() => {});
        }
      } else if (evt.status === 'ENDED') {
        this.voiceStarted = false;
        this.activeRole = null;
        this.isCallInitiator = false;
        callAudioService.playEnded();
      }
      this.notifyListeners(evt);
    }
  }

  subscribe(listener: CallEventListener): () => void {
    this.listeners.add(listener);
    if (this.currentCall) {
      listener(this.currentCall);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  getCurrentCall(): CallBridgeEvent | null {
    return this.currentCall;
  }

  private notifyListeners = (evt: CallBridgeEvent) => {
    this.listeners.forEach((listener) => {
      try {
        listener({ ...evt });
      } catch (err) {
        console.warn('[CallBridgeService] listener error:', err);
      }
    });
  };

  private broadcast(evt: CallBridgeEvent) {
    this.notifyListeners(evt);

    // 1. Local Web Channel sync
    const isWeb =
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function' &&
      typeof localStorage !== 'undefined';

    if (isWeb) {
      if (this.channel) {
        try {
          this.channel.postMessage(evt);
        } catch (e) {}
      }

      try {
        if (evt.status === 'ENDED') {
          this.lastCallJSON = '';
          localStorage.removeItem('pnp_active_call_event');
        } else {
          const jsonStr = JSON.stringify({ ...evt, timestamp: Date.now() });
          this.lastCallJSON = jsonStr;
          localStorage.setItem('pnp_active_call_event', jsonStr);
        }
      } catch (e) {}
    }

    // 2. Central Server Signaling Push (Connects Phone <-> PC across network)
    try {
      if (evt.status === 'ENDED') {
        api.request('/call/end', { method: 'POST' }).catch(() => {});
      } else {
        api.request('/call/signal', {
          method: 'POST',
          body: JSON.stringify({
            status: evt.status,
            caller_name: evt.callerName,
            caller_number: evt.callerNumber,
            role: evt.role,
            initiator_role: evt.initiatorRole,
            incident_id: evt.incidentId,
            channel_name: evt.channelName,
            timestamp: evt.timestamp,
          }),
        }).catch(() => {});
      }
    } catch (_) {}
  }

  /**
   * Officer or Citizen starts emergency call
   */
  startCall(
    callerName: string,
    callerNumber: string,
    role: CallRole = 'PATROL',
    initiatorRole: 'PATROL_OFFICER' | 'CITIZEN' = 'PATROL_OFFICER',
    incidentId?: string
  ) {
    this.lastLocalActionTime = Date.now();
    this.isCallInitiator = true;
    this.activeRole = initiatorRole === 'PATROL_OFFICER' ? 'PATROL' : 'CITIZEN';
    const ts = Date.now();
    const safeRole = role.toLowerCase().replace(/[^a-z0-9]/g, '') || 'call';
    const safeInc = (incidentId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const channelName = safeInc
      ? `pnp-${safeRole}-inc${safeInc}-${String(ts).slice(-6)}`
      : `pnp-${safeRole}-${String(ts).slice(-6)}`;

    this.currentCall = {
      status: 'RINGING',
      callerName,
      callerNumber,
      role,
      initiatorRole,
      incidentId,
      channelName,
      timestamp: ts,
    };
    // Play outgoing ringback for the calling party
    callAudioService.startRinging(true);
    this.broadcast(this.currentCall);
  }

  /**
   * Recipient answers the call -> Both parties move to CONNECTED state and voice starts
   */
  acceptCall() {
    if (this.currentCall) {
      this.lastLocalActionTime = Date.now();
      const prev = this.currentCall;
      this.isCallInitiator = false;
      const myRole = prev.initiatorRole === 'PATROL_OFFICER' ? 'CITIZEN' : 'PATROL';
      this.activeRole = myRole;
      this.currentCall = {
        ...prev,
        status: 'CONNECTED',
        timestamp: Date.now(),
      };
      callAudioService.startConnected();
      // Mark voice as started so the server sync loop doesn't restart it
      this.voiceStarted = true;
      realtimeVoiceService.start(myRole, false, prev.channelName).catch(() => {});
      this.broadcast(this.currentCall);
    }
  }

  private isEnding = false;

  /**
   * Ends call -> Shuts down audio, releases microphone and dismisses all screens
   */
  endCall() {
    if (this.isEnding) return;
    this.isEnding = true;
    this.lastLocalActionTime = Date.now();
    this.voiceStarted = false;
    this.activeRole = null;
    this.isCallInitiator = false;
    try {
      callAudioService.playEnded();
      realtimeVoiceService.stop().catch(() => {});
      const endedEvt: CallBridgeEvent = {
        status: 'ENDED',
        callerName: '',
        callerNumber: '',
        role: 'CITIZEN',
        timestamp: Date.now(),
      };
      this.currentCall = null;
      this.broadcast(endedEvt);
      api.request('/call/voice-clear', { method: 'POST' }).catch(() => {});
    } finally {
      this.isEnding = false;
    }
  }
}

export const callBridgeService = new CallBridgeService();
