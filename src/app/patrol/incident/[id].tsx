import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Linking,
  Image,
  ActivityIndicator,
  Platform,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ShieldAlert,
  Phone,
  PhoneOff,
  Navigation,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Car,
  Check,
  X,
  Mic,
  MicOff,
} from 'lucide-react-native';
import { usePatrolAuth } from '../../../context/PatrolAuthContext';
import { incidentService } from '../../../services/incidentService';
import { patrolIncidentService } from '../../../services/patrolIncidentService';
import { PatrolMapCard } from '../../../components/patrol/PatrolMapCard';
import { callBridgeService } from '../../../services/callBridgeService';
import { realtimeVoiceService } from '../../../services/realtimeVoiceService';
import { formatDateTime, formatCoordinates } from '../../../utils/formatters';
import { handleSafeBack } from '../../../utils/navigation';
import { Incident } from '../../../types/incident';
import {
  isLocalDeviceUri,
  isViewableRemoteEvidenceUri,
  resolveMobileEvidenceUrl,
} from '../../../utils/evidence';

// Inline outgoing call UI shown on the patrol officer's side
function OutgoingCallOverlay({
  name,
  phoneNumber,
  onEnd,
}: {
  name: string;
  phoneNumber: string;
  onEnd: () => void;
}) {
  const [phase, setPhase] = React.useState<'RINGING' | 'CONNECTED'>('RINGING');
  const [seconds, setSeconds] = React.useState(0);
  const [isMuted, setIsMuted] = React.useState(false);

  const fmt = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  // Subscribe to accept/end events from citizen
  React.useEffect(() => {
    const unsubscribe = callBridgeService.subscribe((evt) => {
      if (evt.status === 'CONNECTED') {
        setPhase('CONNECTED');
        setSeconds(0);
        setIsMuted(false);
      } else if (evt.status === 'ENDED') {
        setIsMuted(false);
        onEnd();
      }
    });
    return unsubscribe;
  }, []);

  // Duration timer — only runs when citizen has answered
  React.useEffect(() => {
    if (phase !== 'CONNECTED') return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const iconColor = phase === 'CONNECTED' ? '#10B981' : '#FACC15';
  const borderColor = phase === 'CONNECTED' ? '#10B981' : '#FACC15';
  const bgColor = phase === 'CONNECTED' ? '#0F2A1A' : '#1A2A1A';

  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 99999,
        backgroundColor: 'rgba(10,18,38,0.97)',
        alignItems: 'center',
        justifyContent: 'center',
        ...(Platform.OS === 'web' ? { position: 'fixed' as any } : {}),
      }}
    >
      {/* Status Badge */}
      <Text
        style={{
          color: phase === 'CONNECTED' ? '#10B981' : '#FACC15',
          fontSize: 14,
          fontWeight: '900',
          letterSpacing: 2,
          marginBottom: 16,
        }}
      >
        {phase === 'CONNECTED' ? '● CALL CONNECTED' : 'RINGING...'}
      </Text>

      {/* Caller info */}
      <Text style={{ color: '#fff', fontSize: 26, fontWeight: '900', marginBottom: 4 }}>
        {name || 'Citizen'}
      </Text>
      <Text style={{ color: '#38BDF8', fontSize: 20, fontWeight: '800', letterSpacing: 1.5, marginBottom: 12 }}>
        {phoneNumber || '09171234567'}
      </Text>

      {/* Timer — shown only after connected */}
      {phase === 'CONNECTED' ? (
        <Text style={{ color: '#10B981', fontSize: 18, fontWeight: '900', fontFamily: 'monospace', marginBottom: 24 }}>
          {fmt(seconds)}
        </Text>
      ) : (
        <Text style={{ color: '#64748B', fontSize: 13, marginBottom: 24 }}>
          Waiting for citizen to answer...
        </Text>
      )}

      {/* Phone icon */}
      <View
        style={{
          width: 110,
          height: 110,
          borderRadius: 55,
          backgroundColor: bgColor,
          borderWidth: 3,
          borderColor,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 40,
        }}
      >
        <Phone color={iconColor} size={52} />
      </View>

      {/* Action buttons */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        {phase === 'CONNECTED' && (
          <TouchableOpacity
            onPress={() => {
              const nextMuted = !isMuted;
              setIsMuted(nextMuted);
              realtimeVoiceService.setMute(nextMuted);
            }}
            style={{
              backgroundColor: isMuted ? '#EF4444' : '#334155',
              width: 56,
              height: 56,
              borderRadius: 28,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isMuted ? <MicOff color="#fff" size={24} /> : <Mic color="#fff" size={24} />}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => {
            callBridgeService.endCall();
            onEnd();
          }}
          style={{
            backgroundColor: '#EF4444',
            paddingHorizontal: 40,
            paddingVertical: 18,
            borderRadius: 40,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <PhoneOff color="#fff" size={24} />
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '900', letterSpacing: 1 }}>END CALL</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function PatrolIncidentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { officer, startResponding, markOnScene, resolveIncident, refreshAssignment } = usePatrolAuth();

  const [incident, setIncident] = useState<Incident | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [evidenceImageError, setEvidenceImageError] = useState<boolean>(false);
  const [showEvidencePreview, setShowEvidencePreview] = useState<boolean>(false);

  // Calling modal state
  const [showCallModal, setShowCallModal] = useState<boolean>(false);

  // Simplified Resolution Modal state
  const [showResolveModal, setShowResolveModal] = useState<boolean>(false);
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [resolveSuccessMsg, setResolveSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    loadIncident();
  }, [id]);

  const loadIncident = async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMessage(null);
    setEvidenceImageError(false);
    try {
      let inc = await patrolIncidentService.getIncidentById(id);
      if (!inc) {
        inc = await incidentService.getIncidentById(id);
      }
      if (inc) {
        setIncident(inc);
      }
    } catch (e: any) {
      console.warn('[PatrolIncidentDetail] load error:', e);
      setErrorMessage(e?.message || 'Failed to load latest incident details from server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartResponding = async () => {
    if (!incident) return;
    setIsUpdating(true);
    setErrorMessage(null);
    try {
      const updated = await startResponding(incident.id);
      if (updated) {
        setIncident(updated);
      } else {
        const direct = await patrolIncidentService.updateIncidentStatus(incident.id, 'RESPONDING');
        if (direct) {
          setIncident(direct);
          await refreshAssignment();
        }
      }
    } catch (e: any) {
      console.warn('Status update to RESPONDING error:', e);
      setErrorMessage(e?.message || 'Unable to update status to RESPONDING on server. Please check connection and try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleMarkOnScene = async () => {
    if (!incident) return;
    setIsUpdating(true);
    setErrorMessage(null);
    try {
      const updated = await markOnScene(incident.id);
      if (updated) {
        setIncident(updated);
      } else {
        const direct = await patrolIncidentService.markOnScene(incident.id);
        if (direct) {
          setIncident(direct);
          await refreshAssignment();
        }
      }
    } catch (e: any) {
      console.warn('Status update to ON_SCENE error:', e);
      setErrorMessage(e?.message || 'Unable to update status to ON SCENE on server. Please check connection and try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleOpenNavigation = () => {
    if (!incident) return;
    const destLat = incident.latitude;
    const destLng = incident.longitude;

    const hasOfficerCoords =
      typeof officer?.latitude === 'number' &&
      typeof officer?.longitude === 'number' &&
      !isNaN(officer.latitude) &&
      !isNaN(officer.longitude) &&
      officer.latitude !== 0 &&
      officer.longitude !== 0;

    const navUrl = hasOfficerCoords
      ? `https://www.google.com/maps/dir/?api=1&origin=${officer.latitude},${officer.longitude}&destination=${destLat},${destLng}&travelmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=driving`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.open(navUrl, '_blank');
      }
      return;
    }

    const nativeUrl = Platform.OS === 'ios'
      ? `maps:0,0?q=${destLat},${destLng}`
      : `geo:${destLat},${destLng}?q=${destLat},${destLng}(Emergency Location)`;

    Linking.openURL(nativeUrl).catch(() => {
      Linking.openURL(navUrl);
    });
  };

  const handleConfirmResolution = async () => {
    if (!incident) return;
    setIsResolving(true);
    setErrorMessage(null);
    try {
      let resolved = await resolveIncident(incident.id, resolutionNotes.trim(), 'Resolved');
      if (!resolved) {
        resolved = await patrolIncidentService.resolveIncident(incident.id, resolutionNotes.trim(), 'Resolved');
      }
      if (resolved) {
        setIncident(resolved);
      }
      setResolveSuccessMsg(`✓ Incident ${incident.referenceNumber || incident.id} has been marked as RESOLVED.`);
      setShowResolveModal(false);

      setTimeout(() => {
        router.replace('/patrol/history');
      }, 1200);
    } catch (e: any) {
      console.error('Resolve error:', e);
      setErrorMessage(e?.message || 'Failed to resolve incident on server. Please try again.');
    } finally {
      setIsResolving(false);
    }
  };

  if (isLoading || !incident) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading Incident Details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isNotifiedOrAccepted = ['NEW', 'NOTIFIED', 'ACCEPTED'].includes(incident.status);
  const isResponding = incident.status === 'RESPONDING';
  const isOnScene = incident.status === 'ON_SCENE';
  const isResolved = incident.status === 'RESOLVED';

  const isPhoneReport = incident.callMethod === 'PHONE_CALL';
  const citizenName = isPhoneReport
    ? (incident.callerName || incident.citizenName || 'Phone Caller (No Name Provided)')
    : (incident.citizenName || 'Registered Citizen');
  const citizenPhone = isPhoneReport
    ? (incident.callerPhone || incident.contactNumber || incident.citizenMobile || '')
    : (incident.contactNumber || incident.citizenMobile || '09171234567');
  const refNumber = incident.referenceNumber || `INC-${String(incident.id).padStart(6, '0')}`;

  const handleCallCitizen = async () => {
    if (isPhoneReport) {
      const dialNumber = (citizenPhone || '').replace(/[^+\d*#]/g, '');
      if (!dialNumber) {
        Alert.alert('No Phone Number', 'No caller phone number was recorded for this cellular phone report.');
        return;
      }

      const telUrl = `tel:${dialNumber}`;
      try {
        await Linking.openURL(telUrl);
      } catch {
        Alert.alert(
          'Unable to Open Phone Dialer',
          `Dial ${dialNumber} using your mobile phone app (cellular signal and load/promo required).`
        );
      }
      return;
    }

    if (!showCallModal) {
      callBridgeService.startCall(
        officer?.patrol_unit_name || 'Mobile Patrol Unit 1',
        citizenPhone || '09171234567',
        'CITIZEN',
        'PATROL_OFFICER',
        incident.id
      );
      setShowCallModal(true);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => handleSafeBack(router, '/patrol/dashboard')}>
          <ArrowLeft color="#94A3B8" size={22} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{refNumber}</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={loadIncident}>
          <RefreshCw color="#60A5FA" size={18} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {/* Error Alert Banner */}
        {errorMessage && (
          <View style={styles.toastError}>
            <AlertTriangle color="#EF4444" size={20} />
            <Text style={styles.toastErrorText}>{errorMessage}</Text>
          </View>
        )}

        {/* Success Toast Banner */}
        {resolveSuccessMsg && (
          <View style={styles.toastSuccess}>
            <CheckCircle2 color="#10B981" size={20} />
            <Text style={styles.toastSuccessText}>{resolveSuccessMsg}</Text>
          </View>
        )}

        {/* Current Status Tracker Banner */}
        <View
          style={[
            styles.statusBanner,
            isResponding && styles.statusBannerResponding,
            isOnScene && styles.statusBannerOnScene,
            isResolved && styles.statusBannerResolved,
          ]}
        >
          <ShieldAlert
            color={
              isResolved ? '#10B981' : isOnScene ? '#FACC15' : isResponding ? '#60A5FA' : '#F59E0B'
            }
            size={26}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.statusBannerTitle}>STATUS: {incident.status}</Text>
            <Text style={styles.statusBannerSub}>
              {isResolved
                ? 'Incident resolved and archived.'
                : isOnScene
                ? 'Patrol Unit ON SCENE. Conduct assessment and resolve incident.'
                : isResponding
                ? 'Patrol Unit EN ROUTE to emergency location.'
                : 'Incident assigned. Click START RESPONDING to begin route.'}
            </Text>
          </View>
        </View>

        {/* Interactive Map & Route Section */}
        <Text style={styles.sectionHeader}>INCIDENT NAVIGATION & LOCATION</Text>
        <PatrolMapCard
          officerLat={officer?.latitude ?? null}
          officerLng={officer?.longitude ?? null}
          incidentLat={incident.latitude}
          incidentLng={incident.longitude}
          distanceKm={incident.distanceKm}
          incidentAddress={incident.description || 'Butuan City Incident Target'}
          incidentRef={refNumber}
          emergencyType={incident.emergencyType}
          incidentStatus={incident.status}
          officerName={officer?.name || officer?.badgeNumber}
          patrolUnitName={officer?.unitName || (officer as any)?.patrol_unit_name || 'Patrol Unit'}
          patrolStatus={officer?.status || (isOnScene ? 'ON_SCENE' : isResponding ? 'RESPONDING' : 'ASSIGNED')}
          isOnScene={isOnScene}
          onNavigatePress={handleOpenNavigation}
        />

        {/* Incident Info Card */}
        <View style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>INCIDENT INFORMATION</Text>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Emergency Type</Text>
            <Text style={styles.infoValHighlight}>{incident.emergencyType}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Time Reported</Text>
            <Text style={styles.infoVal}>{formatDateTime(incident.timestamp)}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>GPS Coordinates</Text>
            <Text style={styles.infoValMono}>
              {formatCoordinates(incident.latitude, incident.longitude)}
            </Text>
          </View>

          <View style={styles.infoRowNoBorder}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.infoLabel}>{isPhoneReport ? 'Caller Informant' : 'Citizen Informant'}</Text>
              <Text style={styles.citizenNameText}>{citizenName}</Text>
              {isPhoneReport ? (
                <Text style={styles.callerPhoneSubtext}>
                  {citizenPhone || 'No phone number provided'}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.contactBtn}
              onPress={handleCallCitizen}
            >
              <Phone color="#FFFFFF" size={14} />
              <Text style={styles.contactBtnText}>CALL CITIZEN</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Citizen Evidence / Incident Detail Section */}
        {(() => {
          const photoUri = resolveMobileEvidenceUrl(
            incident.photoUrl || incident.attachments?.find((att) => att.type === 'image')?.uri
          );
          const videoUri = resolveMobileEvidenceUrl(
            incident.videoUrl || incident.attachments?.find((att) => att.type === 'video')?.uri
          );
          const hasEvidenceContent = Boolean(incident.description || incident.locationDetails || photoUri || videoUri);
          if (!hasEvidenceContent) return null;

          const canRenderPhoto = isViewableRemoteEvidenceUri(photoUri) && !evidenceImageError;
          const canOpenVideo = isViewableRemoteEvidenceUri(videoUri);

          return (
            <View style={styles.evidenceCard}>
              <Text style={styles.evidenceTitle}>
                {isPhoneReport ? 'INCIDENT DETAIL' : 'EVIDENCE & CITIZEN NOTES'}
              </Text>

              {isPhoneReport && incident.locationDetails ? (
                <Text style={styles.locationDetailsSubtext}>{incident.locationDetails}</Text>
              ) : null}

              {incident.description ? (
                <Text style={styles.descriptionText}>"{incident.description}"</Text>
              ) : null}

              {photoUri ? (
                <View style={styles.mediaContainer}>
                  <Text style={styles.mediaLabel}>ATTACHED PHOTO EVIDENCE:</Text>
                  {canRenderPhoto ? (
                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() => setShowEvidencePreview(true)}
                      style={{
                        borderRadius: 10,
                        overflow: 'hidden',
                        borderWidth: 1,
                        borderColor: '#334155',
                        backgroundColor: '#0F172A',
                      }}
                    >
                      <Image
                        source={{ uri: photoUri }}
                        style={styles.evidenceImage}
                        resizeMode="cover"
                        onError={() => setEvidenceImageError(true)}
                      />
                      <View
                        style={{
                          paddingVertical: 6,
                          paddingHorizontal: 10,
                          backgroundColor: '#1E293B',
                          borderTopWidth: 1,
                          borderTopColor: '#334155',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: '#94A3B8', fontSize: 11, fontWeight: '600' }}>
                          Citizen Evidence Photo
                        </Text>
                        <Text style={{ color: '#60A5FA', fontSize: 11, fontWeight: '700' }}>
                          TAP TO VIEW
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View
                      style={{
                        padding: 14,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#475569',
                        backgroundColor: '#0F172A',
                        alignItems: 'center',
                      }}
                    >
                      <AlertTriangle color="#F59E0B" size={20} />
                      <Text
                        style={{
                          color: '#CBD5E1',
                          fontSize: 12,
                          fontWeight: '600',
                          marginTop: 6,
                          textAlign: 'center',
                        }}
                      >
                        Evidence photo unavailable on this device
                      </Text>
                      <Text
                        style={{
                          color: '#64748B',
                          fontSize: 11,
                          marginTop: 2,
                          textAlign: 'center',
                        }}
                      >
                        {isLocalDeviceUri(photoUri)
                          ? 'Captured before server upload sync on reporter device.'
                          : 'Could not download evidence image from server.'}
                      </Text>
                    </View>
                  )}
                </View>
              ) : null}

              {videoUri ? (
                <View style={styles.mediaContainer}>
                  <Text style={styles.mediaLabel}>ATTACHED VIDEO EVIDENCE:</Text>
                  {canOpenVideo ? (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(videoUri)}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#1E40AF',
                        backgroundColor: '#0F172A',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: '#E2E8F0', fontSize: 12, fontWeight: '600' }}>
                        Citizen Video Evidence Ready
                      </Text>
                      <Text style={{ color: '#60A5FA', fontSize: 12, fontWeight: '700' }}>
                        OPEN VIDEO
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={{ color: '#94A3B8', fontSize: 12 }}>
                      Video attachment recorded on citizen device (unavailable remotely).
                    </Text>
                  )}
                </View>
              ) : null}

              <Modal
                visible={showEvidencePreview && canRenderPhoto}
                transparent
                animationType="fade"
                onRequestClose={() => setShowEvidencePreview(false)}
              >
                <View
                  style={{
                    flex: 1,
                    backgroundColor: 'rgba(2, 6, 23, 0.94)',
                    justifyContent: 'center',
                    alignItems: 'center',
                    padding: 16,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => setShowEvidencePreview(false)}
                    style={{
                      position: 'absolute',
                      top: 48,
                      right: 20,
                      zIndex: 10,
                      backgroundColor: '#1E293B',
                      borderRadius: 20,
                      padding: 10,
                      borderWidth: 1,
                      borderColor: '#334155',
                    }}
                  >
                    <X color="#F8FAFC" size={22} />
                  </TouchableOpacity>
                  {photoUri ? (
                    <Image
                      source={{ uri: photoUri }}
                      style={{ width: '100%', height: '75%' }}
                      resizeMode="contain"
                    />
                  ) : null}
                </View>
              </Modal>
            </View>
          );
        })()}

        {/* Sequential Officer Action Controls */}
        {!isResolved && (
          <View style={styles.actionControls}>
            {isNotifiedOrAccepted && (
              <TouchableOpacity
                style={[styles.btnAction, styles.btnResponding, isUpdating && styles.btnDisabled]}
                onPress={handleStartResponding}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Car color="#FFFFFF" size={22} />
                    <Text style={styles.btnActionText}>START RESPONDING</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {isResponding && (
              <TouchableOpacity
                style={[styles.btnAction, styles.btnOnScene, isUpdating && styles.btnDisabled]}
                onPress={handleMarkOnScene}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <MapPin color="#FFFFFF" size={22} />
                    <Text style={styles.btnActionText}>MARK AS ON SCENE</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {isOnScene && (
              <TouchableOpacity
                style={[styles.btnAction, styles.btnResolve]}
                onPress={() => setShowResolveModal(true)}
              >
                <CheckCircle2 color="#FFFFFF" size={22} />
                <Text style={styles.btnActionText}>RESOLVE INCIDENT</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Outgoing Call Overlay for Patrol Officer */}
      {showCallModal && (
        <OutgoingCallOverlay
          name={citizenName}
          phoneNumber={citizenPhone}
          onEnd={() => {
            setShowCallModal(false);
          }}
        />
      )}

      {/* Simplified Resolution Confirmation Modal */}
      <Modal visible={showResolveModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.resolveCard}>
            <View style={styles.resolveHeader}>
              <CheckCircle2 color="#10B981" size={36} />
              <Text style={styles.resolveTitle}>RESOLVE INCIDENT</Text>
              <Text style={styles.resolveSub}>Are you sure you want to mark this incident as resolved?</Text>
            </View>

            <View style={styles.resolveInfoBox}>
              <Text style={styles.resolveInfoLabel}>Incident Ref:</Text>
              <Text style={styles.resolveInfoVal}>{refNumber}</Text>
            </View>

            <View style={styles.resolveNotesBox}>
              <Text style={styles.resolveNotesLabel}>Optional Notes (Optional):</Text>
              <TextInput
                style={styles.notesInput}
                placeholder="Type any optional resolution details or leave empty..."
                placeholderTextColor="#64748B"
                multiline
                numberOfLines={3}
                value={resolutionNotes}
                onChangeText={setResolutionNotes}
              />
            </View>

            <View style={styles.modalBtnGroup}>
              <TouchableOpacity
                style={styles.btnCancel}
                onPress={() => setShowResolveModal(false)}
                disabled={isResolving}
              >
                <Text style={styles.btnCancelText}>CANCEL</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btnConfirmResolve, isResolving && styles.btnDisabled]}
                onPress={handleConfirmResolution}
                disabled={isResolving}
              >
                {isResolving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.btnConfirmResolveText}>RESOLVE INCIDENT</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  loadingCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#94A3B8',
    marginTop: 12,
    fontSize: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    padding: 16,
    paddingBottom: 30,
  },
  toastSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 78, 59, 0.9)',
    borderColor: '#10B981',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  toastSuccessText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
  },
  toastError: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(127, 29, 29, 0.9)',
    borderColor: '#EF4444',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  toastErrorText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  statusBannerResponding: {
    backgroundColor: '#1E3A8A',
    borderColor: '#2563EB',
  },
  statusBannerOnScene: {
    backgroundColor: '#713F12',
    borderColor: '#CA8A04',
  },
  statusBannerResolved: {
    backgroundColor: '#064E3B',
    borderColor: '#10B981',
  },
  statusBannerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  statusBannerSub: {
    color: '#CBD5E1',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 16,
  },
  sectionHeader: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
  },
  detailsCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    marginVertical: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  detailsTitle: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  infoRowNoBorder: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  infoLabel: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  infoVal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  infoValHighlight: {
    color: '#F87171',
    fontSize: 13,
    fontWeight: '800',
  },
  infoValMono: {
    color: '#38BDF8',
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  citizenNameText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  callerPhoneSubtext: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 2,
  },
  locationDetailsSubtext: {
    color: '#93C5FD',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16A34A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  contactBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  evidenceCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  evidenceTitle: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  descriptionText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 12,
    lineHeight: 18,
  },
  mediaContainer: {},
  mediaLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    marginBottom: 6,
  },
  evidenceImage: {
    width: '100%',
    height: 180,
    borderRadius: 10,
  },
  actionControls: {
    marginTop: 6,
  },
  btnAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 10,
    elevation: 4,
  },
  btnResponding: {
    backgroundColor: '#2563EB',
  },
  btnOnScene: {
    backgroundColor: '#CA8A04',
  },
  btnResolve: {
    backgroundColor: '#16A34A',
  },
  btnActionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  resolveCard: {
    backgroundColor: '#0F172A',
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#334155',
    padding: 20,
    gap: 14,
  },
  resolveHeader: {
    alignItems: 'center',
    gap: 6,
  },
  resolveTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
  },
  resolveSub: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
  },
  resolveInfoBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#1E293B',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  resolveInfoLabel: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  resolveInfoVal: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  resolveNotesBox: {
    gap: 6,
  },
  resolveNotesLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  notesInput: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 12,
    color: '#FFFFFF',
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#334155',
    textAlignVertical: 'top',
    minHeight: 80,
  },
  modalBtnGroup: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  btnCancel: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnCancelText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  btnConfirmResolve: {
    flex: 1.5,
    backgroundColor: '#16A34A',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnConfirmResolveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
});
