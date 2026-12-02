import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Modal, TouchableOpacity, Platform } from 'react-native';
import { Phone, PhoneOff, PhoneCall, Mic, MicOff, ShieldAlert, User } from 'lucide-react-native';
import { callBridgeService, CallBridgeEvent } from '../../services/callBridgeService';
import { realtimeVoiceService } from '../../services/realtimeVoiceService';
import { usePatrolAuth } from '../../context/PatrolAuthContext';

export const IncomingCallModal: React.FC = () => {
  const { officer, activeAssignment, incomingAlert } = usePatrolAuth();
  const officerRef = useRef(officer);
  const activeAssignmentRef = useRef(activeAssignment);
  const incomingAlertRef = useRef(incomingAlert);
  officerRef.current = officer;
  activeAssignmentRef.current = activeAssignment;
  incomingAlertRef.current = incomingAlert;

  const [incomingCall, setIncomingCall] = useState<CallBridgeEvent | null>(null);
  const incomingCallRef = useRef<CallBridgeEvent | null>(null);
  const [callState, setCallState] = useState<'RINGING' | 'CONNECTED' | 'IDLE'>('IDLE');
  const [durationSecs, setDurationSecs] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [voiceTransport, setVoiceTransport] = useState<'agora' | 'chunks' | null>(null);

  const isForThisOfficer = (evt: CallBridgeEvent): boolean => {
    const currentOfficer = officerRef.current;
    if (!currentOfficer?.id) return false;
    if (evt.targetPatrolId) {
      return String(currentOfficer.id) === String(evt.targetPatrolId);
    }
    if (evt.incidentId) {
      const activeId = activeAssignmentRef.current?.id;
      const alertIncId = (incomingAlertRef.current as any)?.incidentId;
      return (
        (Boolean(activeId) && String(activeId) === String(evt.incidentId)) ||
        (Boolean(alertIncId) && String(alertIncId) === String(evt.incidentId))
      );
    }
    return true;
  };

  useEffect(() => {
    const unsubscribe = callBridgeService.subscribe((evt: CallBridgeEvent) => {
      // Check if call is for this specific PATROL officer and initiated by CITIZEN
      if (evt.status === 'RINGING' && evt.role === 'PATROL' && evt.initiatorRole === 'CITIZEN') {
        if (!isForThisOfficer(evt)) return;
        incomingCallRef.current = evt;
        setIncomingCall(evt);
        setCallState('RINGING');
        setDurationSecs(0);
        setIsMuted(false);
      } else if (
        evt.status === 'CONNECTED' &&
        (incomingCallRef.current || (evt.role === 'PATROL' && evt.initiatorRole === 'CITIZEN' && isForThisOfficer(evt)))
      ) {
        if (!incomingCallRef.current) {
          incomingCallRef.current = evt;
          setIncomingCall(evt);
        }
        setCallState('CONNECTED');
      } else if (evt.status === 'ENDED') {
        incomingCallRef.current = null;
        setCallState('IDLE');
        setIncomingCall(null);
        setDurationSecs(0);
        setIsMuted(false);
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (callState !== 'CONNECTED') {
      setVoiceTransport(null);
      return;
    }
    setVoiceTransport(realtimeVoiceService.getActiveTransport());
    const interval = setInterval(() => {
      setDurationSecs((prev) => prev + 1);
      setVoiceTransport(realtimeVoiceService.getActiveTransport());
    }, 1000);
    return () => clearInterval(interval);
  }, [callState]);

  const handleAcceptCall = () => {
    setCallState('CONNECTED');
    setDurationSecs(0);
    setIsMuted(false);
    try {
      callBridgeService.acceptCall();
    } catch (e) {
      console.warn('[IncomingCallModal] Accept call error:', e);
    }
  };

  const handleDeclineCall = () => {
    incomingCallRef.current = null;
    setCallState('IDLE');
    setIncomingCall(null);
    setIsMuted(false);
    try {
      callBridgeService.endCall();
    } catch (e) {
      console.warn('[IncomingCallModal] End call error:', e);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    realtimeVoiceService.setMute(next);
  };

  if (!incomingCall || callState === 'IDLE') return null;

  const fmtDuration = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <Modal visible={true} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Top Banner */}
          <View style={[styles.headerBanner, callState === 'CONNECTED' && styles.headerBannerConnected]}>
            <ShieldAlert color="#FFFFFF" size={24} />
            <Text style={styles.bannerText}>
              {callState === 'CONNECTED' ? '● IN-APP EMERGENCY CALL ACTIVE' : '🚨 INCOMING CITIZEN 911 CALL'}
            </Text>
          </View>

          <View style={styles.content}>
            <View style={styles.avatarCircle}>
              <PhoneCall color={callState === 'CONNECTED' ? '#10B981' : '#F59E0B'} size={40} />
            </View>

            <Text style={styles.callerName}>{incomingCall.callerName || 'Registered Citizen'}</Text>
            <Text style={styles.callerNumber}>
              {callState === 'CONNECTED' ? fmtDuration(durationSecs) : incomingCall.callerNumber || '0917 123 4567'}
            </Text>

            {incomingCall.incidentId && (
              <View style={styles.incBadge}>
                <Text style={styles.incBadgeText}>REF: {incomingCall.incidentId}</Text>
              </View>
            )}

            <Text style={styles.subText}>
              {callState === 'CONNECTED'
                ? voiceTransport === 'agora'
                  ? '● Agora RTC real-time two-way audio active between patrol and citizen informant.'
                  : 'Two-way secure audio connection active between patrol and citizen informant.'
                : 'Citizen is requesting immediate direct contact for this emergency.'}
            </Text>

            {callState === 'RINGING' ? (
              /* Ringing Controls: Accept / Decline */
              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.btnDecline} onPress={handleDeclineCall}>
                  <PhoneOff color="#FFFFFF" size={22} />
                  <Text style={styles.btnDeclineText}>DECLINE</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.btnAccept} onPress={handleAcceptCall}>
                  <Phone color="#FFFFFF" size={22} />
                  <Text style={styles.btnAcceptText}>ANSWER</Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* Connected Controls: Mute / End */
              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.btnMute, isMuted && styles.btnMuteActive]}
                  onPress={toggleMute}
                >
                  {isMuted ? <MicOff color="#FFFFFF" size={20} /> : <Mic color="#FFFFFF" size={20} />}
                  <Text style={styles.btnMuteText}>{isMuted ? 'UNMUTE' : 'MUTE'}</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.btnEnd} onPress={handleDeclineCall}>
                  <PhoneOff color="#FFFFFF" size={22} />
                  <Text style={styles.btnEndText}>END CALL</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 11, 24, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0F172A',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#334155',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  headerBanner: {
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  headerBannerConnected: {
    backgroundColor: '#059669',
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  content: {
    padding: 24,
    alignItems: 'center',
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#1E293B',
    borderWidth: 2,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  callerName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  callerNumber: {
    color: '#38BDF8',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  incBadge: {
    marginTop: 10,
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#475569',
  },
  incBadgeText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  subText: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 18,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 24,
    width: '100%',
  },
  btnDecline: {
    flex: 1,
    backgroundColor: '#EF4444',
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDeclineText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  btnAccept: {
    flex: 1,
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnAcceptText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  btnMute: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnMuteActive: {
    backgroundColor: '#EF4444',
  },
  btnMuteText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  btnEnd: {
    flex: 1,
    backgroundColor: '#EF4444',
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnEndText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
});

