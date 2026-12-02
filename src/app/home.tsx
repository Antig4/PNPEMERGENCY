import React, { useState, useCallback, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView, RefreshControl, Alert, Image, Linking, Platform } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield, User, History, ChevronDown, ChevronUp, Phone, Building2, MapPin, Sliders, XCircle } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useRoleGuard } from '../hooks/useRoleGuard';
import { EmergencyButton } from '../components/EmergencyButton';
import { LocationStatus } from '../components/LocationStatus';
import { IncidentCard } from '../components/IncidentCard';
import { CategoryPickerModal } from '../components/CategoryPickerModal';
import { IncidentDetailsModal } from '../components/IncidentDetailsModal';
import { ResponderCallModal } from '../components/ResponderCallModal';
import { locationService } from '../services/locationService';
import { incidentService } from '../services/incidentService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../services/api';
import { getStationLogoAsset } from '../utils/stationLogo';
import { LocationCoordinates } from '../types/location';
import { EmergencyCategory, Incident } from '../types/incident';

interface LocalPoliceStation {
  id: string;
  name: string;
  code: string;
  address: string;
  contactNumber: string;
  logoUrl?: string | null;
}

const CACHED_STATIONS_KEY = 'cached_police_stations_v1';

const BUTUAN_POLICE_STATIONS: LocalPoliceStation[] = [
  {
    id: 'bcps1',
    name: 'BCPS1',
    code: 'BCPO-PS1',
    address: 'J.C Aquino Ave., cor A.D Curato St., Butuan City',
    contactNumber: '09094177188',
  },
  {
    id: 'bcps2',
    name: 'BCPS2',
    code: 'BCPO-PS2',
    address: 'J. Satorre St. Brgy. Holy Redeemer, Butuan City',
    contactNumber: '09985987295',
  },
  {
    id: 'bcps3',
    name: 'BCPS3',
    code: 'BCPO-PS3',
    address: 'Brgy. Bayanihan, Butuan City',
    contactNumber: '09985987297',
  },
  {
    id: 'bcps4',
    name: 'BCPS4',
    code: 'BCPO-PS4',
    address: 'Brgy. Ampayon, Butuan City',
    contactNumber: '09985987299',
  },
  {
    id: 'bcps5',
    name: 'BCPS5',
    code: 'BCPO-PS5',
    address: 'P-10 Brgy. San Mateo, Butuan City',
    contactNumber: '09985987301',
  },
  {
    id: 'bcps6',
    name: 'BCPS6',
    code: 'BCPO-PS6',
    address: 'P-10 Brgy. Los Angeles, Butuan City',
    contactNumber: '09641324263',
  },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user, activeIncident, refreshActiveIncident, setActiveIncident } = useAuth();
  // Enforce CITIZEN-only access — redirects patrol officers to /patrol/dashboard
  useRoleGuard('CITIZEN');

  const [location, setLocation] = useState<LocationCoordinates | null>(null);
  const [isLocationReady, setIsLocationReady] = useState<boolean>(false);
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);
  const [servicesDisabled, setServicesDisabled] = useState<boolean>(false);
  const [isFetchingLocation, setIsFetchingLocation] = useState<boolean>(false);

  const [emergencyCategory, setEmergencyCategory] = useState<EmergencyCategory>('Crime / Police Emergency');
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [showIncidentModal, setShowIncidentModal] = useState<boolean>(false);
  const [showResponderCallModal, setShowResponderCallModal] = useState<boolean>(false);
  const [createdIncidentForCall, setCreatedIncidentForCall] = useState<Incident | null>(null);
  const [isSendingEmergency, setIsSendingEmergency] = useState<boolean>(false);

  const [isStationDropdownOpen, setIsStationDropdownOpen] = useState<boolean>(false);
  const [policeStations, setPoliceStations] = useState<LocalPoliceStation[]>(BUTUAN_POLICE_STATIONS);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  // Tracks a recently-cancelled incident so we can show a dismissible notification
  const [cancelledNotice, setCancelledNotice] = useState<Incident | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(CACHED_STATIONS_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 6) {
          setPoliceStations(parsed);
        }
      } catch (_) {}
    }).catch(() => {});
  }, []);

  const syncStationDirectoryCache = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${API_BASE_URL}/stations/directory`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) return;
      const json = await res.json();
      const remoteList: any[] = json?.data;
      if (!Array.isArray(remoteList) || remoteList.length === 0) return;

      const merged = BUTUAN_POLICE_STATIONS.map((fallback) => {
        const match = remoteList.find(
          (r) => String(r.station_code || '').toUpperCase() === fallback.code
        );
        if (!match) return fallback;
        return {
          ...fallback,
          name: match.station_name || fallback.name,
          address: match.address || fallback.address,
          contactNumber: match.contact_number || fallback.contactNumber,
          logoUrl: match.logo_url || fallback.logoUrl || null,
        };
      });

      setPoliceStations(merged);
      await AsyncStorage.setItem(CACHED_STATIONS_KEY, JSON.stringify(merged));
    } catch (_) {
      // Offline or unreachable — keep locally available station contacts untouched
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadInitialState();
      void syncStationDirectoryCache();
    }, [syncStationDirectoryCache])
  );

  const handleCallPoliceStationNative = async (station: LocalPoliceStation) => {
    const dialNumber = (station.contactNumber || '').replace(/[^+\d*#]/g, '');
    if (!dialNumber) {
      Alert.alert('No Telephone Number', `No verified contact number found for ${station.name}.`);
      return;
    }

    const telUrl = `tel:${dialNumber}`;
    try {
      await Linking.openURL(telUrl);
    } catch (err) {
      console.warn(`[HomeScreen] Could not open native phone dialer for ${station.name}:`, err);
      const msg = `Could not open the Phone app automatically. Please dial ${dialNumber} for ${station.name}.`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('Phone Dialer Unavailable', msg);
      }
    }
  };

  const loadInitialState = async () => {
    await fetchGPSLocation();
    const active = await refreshActiveIncident();

    // If we got back a cancelled incident, surface the notice banner
    if (!active) {
      try {
        const history = await incidentService.getIncidentHistory();
        const mostRecent = history[0];
        if (mostRecent && mostRecent.status === 'CANCELLED') {
          setCancelledNotice(mostRecent);
        }
      } catch (_) {}
    }
  };

  const fetchGPSLocation = async () => {
    setIsFetchingLocation(true);
    setPermissionDenied(false);
    setServicesDisabled(false);

    try {
      const isEnabled = await locationService.checkLocationServicesEnabled();
      if (!isEnabled) {
        setServicesDisabled(true);
        setIsLocationReady(false);
        setIsFetchingLocation(false);
        return;
      }

      const coords = await locationService.getCurrentLocation();
      setLocation(coords);
      setIsLocationReady(true);
    } catch (e: any) {
      console.warn('[HomeScreen] fetchGPSLocation error:', e.message);
      if (e.message.includes('permission denied')) {
        setPermissionDenied(true);
      } else if (e.message.includes('Location Services')) {
        setServicesDisabled(true);
      }
      setIsLocationReady(false);
    } finally {
      setIsFetchingLocation(false);
    }
  };

  const handleOpenSettings = () => {
    locationService.openDeviceSettings();
  };

  const handleSendEmergency = async () => {
    // If there is an ongoing active incident (not resolved/cancelled), alert citizen
    if (activeIncident && activeIncident.status !== 'RESOLVED' && activeIncident.status !== 'CANCELLED') {
      Alert.alert(
        'Active Emergency in Progress',
        `You already have an active emergency alert (${activeIncident.referenceNumber || activeIncident.id}) in progress.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'View Incident', onPress: () => router.push(`/incident/${activeIncident.id}`) },
        ]
      );
      return;
    }

    // Acquire GPS location first if not ready
    if (!location || !isLocationReady) {
      try {
        const currentCoords = await locationService.getCurrentLocation();
        setLocation(currentCoords);
        setIsLocationReady(true);
      } catch (locErr: any) {
        Alert.alert(
          'Unable to obtain location',
          'Unable to get your current location. Please make sure Location Services (GPS) are enabled.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Retry', onPress: handleSendEmergency },
            { text: 'Enable Settings', onPress: handleOpenSettings },
          ]
        );
        return;
      }
    }

    // Open Incident Details Form Modal FIRST (Requirement: form must be submitted before call)
    setShowIncidentModal(true);
  };

  const handleFormSubmit = async (formData: {
    emergencyType: EmergencyCategory;
    description: string;
    photoUrl?: string;
    videoUrl?: string;
  }) => {
    let currentCoords = location;
    if (!currentCoords) {
      currentCoords = await locationService.getCurrentLocation();
      setLocation(currentCoords);
    }

    setIsSendingEmergency(true);
    try {
      // Create incident in backend FIRST (Server-authoritative GIS Routing)
      const newIncident = await incidentService.createIncident({
        citizenId: user?.id || 'CIT-88219',
        emergencyType: formData.emergencyType,
        location: currentCoords,
        contactNumber: user?.mobileNumber || '09171234567',
        description: formData.description,
        photoUrl: formData.photoUrl,
        videoUrl: formData.videoUrl,
      });

      setActiveIncident(newIncident);
      setCreatedIncidentForCall(newIncident);
      setShowIncidentModal(false);
      setShowResponderCallModal(true);
    } catch (err: any) {
      Alert.alert('Emergency Submission Error', err?.message || 'Failed to register emergency report.');
      throw err;
    } finally {
      setIsSendingEmergency(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInitialState();
    setRefreshing(false);
  };

  const firstName = user?.firstName || user?.fullName?.split(' ')[0] || 'Citizen';

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topHeader}>
        <View style={styles.headerLeft}>
          <View style={styles.smallShield}>
            <Shield color="#3B82F6" size={20} />
          </View>
          <View>
            <Text style={styles.greetingText}>Hello, {firstName} 👋</Text>
            <Text style={styles.subGreetingText}>PNP EmergencyLink Citizen App</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => router.push('/history')}
          >
            <History color="#94A3B8" size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => router.push('/profile')}
          >
            <User color="#94A3B8" size={20} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" />
        }
      >
        {/* Active Incident Banner (only if active incident exists and is NOT resolved/cancelled) */}
        {activeIncident && activeIncident.status !== 'RESOLVED' && activeIncident.status !== 'CANCELLED' && (
          <View style={styles.activeIncidentSection}>
            <IncidentCard
              incident={activeIncident}
              isActiveHighlight={true}
              onPress={() => router.push(`/incident/${activeIncident.id}`)}
            />
          </View>
        )}

        {/* Cancellation Notice Banner — shown when admin cancels an incident */}
        {cancelledNotice && (
          <View style={styles.cancelledNoticeBanner}>
            <View style={styles.cancelledNoticeIconRow}>
              <XCircle color="#F87171" size={20} />
              <Text style={styles.cancelledNoticeTitle}>Report Cancelled by Admin</Text>
            </View>
            <Text style={styles.cancelledNoticeRef}>Reference: {cancelledNotice.id}</Text>
            <Text style={styles.cancelledNoticeBody}>
              Your emergency report was cancelled by PNP Dispatch. You may submit a new report if this was an error or if you still need assistance.
            </Text>
            <View style={styles.cancelledNoticeActions}>
              <TouchableOpacity
                style={styles.cancelledNoticeDismiss}
                onPress={() => setCancelledNotice(null)}
              >
                <Text style={styles.cancelledNoticeDismissText}>Dismiss</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelledNoticeNewReport}
                onPress={() => setCancelledNotice(null)}
              >
                <Text style={styles.cancelledNoticeNewReportText}>Send New Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Location Status Bar */}
        <LocationStatus
          coordinates={location}
          isReady={isLocationReady}
          permissionDenied={permissionDenied}
          servicesDisabled={servicesDisabled}
          isLoading={isFetchingLocation}
          onRefresh={fetchGPSLocation}
          onOpenSettings={handleOpenSettings}
        />

        {/* Emergency Category Selector Bar */}
        <View style={styles.categorySelectorContainer}>
          <Text style={styles.categoryLabel}>EMERGENCY TYPE:</Text>
          <TouchableOpacity
            style={styles.categoryChip}
            onPress={() => setShowCategoryModal(true)}
          >
            <Text style={styles.categoryChipText}>{emergencyCategory}</Text>
            <Sliders color="#60A5FA" size={14} />
          </TouchableOpacity>
        </View>

        {/* Primary Emergency Action Section */}
        <View style={styles.emergencySection}>
          <EmergencyButton
            onPress={handleSendEmergency}
            isLoading={isSendingEmergency}
            disabled={isFetchingLocation && !location}
            emergencyType={emergencyCategory}
          />
          <Text style={styles.instructionText}>
            Tap to instantly broadcast your GPS coordinates to nearest PNP patrol officer
          </Text>
        </View>

        {/* Call a Police Station Expandable Directory */}
        <View style={styles.stationDirectorySection}>
          <TouchableOpacity
            style={styles.stationDropdownTrigger}
            onPress={() => setIsStationDropdownOpen((prev) => !prev)}
            activeOpacity={0.8}
          >
            <View style={styles.stationTriggerLeft}>
              <View style={styles.stationTriggerIcon}>
                <Building2 color="#60A5FA" size={20} />
              </View>
              <View>
                <Text style={styles.stationDropdownTitle}>Call a Police Station</Text>
                <Text style={styles.stationDropdownSub}>Tap to choose from 6 BCPO stations</Text>
              </View>
            </View>
            {isStationDropdownOpen ? (
              <ChevronUp color="#94A3B8" size={20} />
            ) : (
              <ChevronDown color="#94A3B8" size={20} />
            )}
          </TouchableOpacity>

          {isStationDropdownOpen && (
            <View style={styles.stationList}>
              {policeStations.map((station) => (
                <View key={station.id} style={styles.stationCard}>
                  <View style={styles.stationLogoWrap}>
                    <Image
                      source={getStationLogoAsset(station.code, station.name, station.logoUrl)}
                      style={styles.stationLogoImg}
                      resizeMode="contain"
                    />
                  </View>

                  <View style={styles.stationInfo}>
                    <Text style={styles.stationNameText}>{station.name}</Text>
                    <View style={styles.stationMetaRow}>
                      <MapPin color="#64748B" size={12} />
                      <Text style={styles.stationAddressText} numberOfLines={2}>
                        {station.address}
                      </Text>
                    </View>
                    <Text style={styles.stationPhoneText}>{station.contactNumber}</Text>
                  </View>

                  {/* Native Android Phone Dialer (Intent ACTION_DIAL via tel: — works offline using cellular SIM) */}
                  <TouchableOpacity
                    style={styles.stationCallBtn}
                    onPress={() => void handleCallPoliceStationNative(station)}
                    activeOpacity={0.75}
                    accessibilityLabel={`Call ${station.name} at ${station.contactNumber}`}
                  >
                    <Phone color="#FFFFFF" size={16} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Emergency Category Selector Modal */}
      <CategoryPickerModal
        visible={showCategoryModal}
        selectedCategory={emergencyCategory}
        onSelect={(cat) => setEmergencyCategory(cat)}
        onClose={() => setShowCategoryModal(false)}
      />

      {/* Incident Form Modal — Mandatory Submission Before Call */}
      <IncidentDetailsModal
        visible={showIncidentModal}
        onClose={() => setShowIncidentModal(false)}
        onSubmit={handleFormSubmit}
        location={location}
        initialCategory={emergencyCategory}
        isSubmitting={isSendingEmergency}
      />

      {/* Responder Confirmation & Phone Call Trigger Modal */}
      <ResponderCallModal
        visible={showResponderCallModal}
        incident={createdIncidentForCall}
        onConfirmContact={async (incId) => {
          try {
            console.log('[Home] Citizen confirmed responder contacted for incident:', incId);
          } catch (e) {
            console.warn('Confirm contact update error:', e);
          }
        }}
        onContinue={() => {
          setShowResponderCallModal(false);
          if (createdIncidentForCall) {
            router.push(`/incident/${createdIncidentForCall.id}`);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  smallShield: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  greetingText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  subGreetingText: {
    color: '#94A3B8',
    fontSize: 11,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  scrollContent: {
    paddingBottom: 30,
  },
  activeIncidentSection: {
    marginHorizontal: 16,
    marginTop: 10,
  },
  categorySelectorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginVertical: 4,
    backgroundColor: '#1E293B',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  categoryLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: '#2563EB',
  },
  categoryChipText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '700',
  },
  emergencySection: {
    alignItems: 'center',
    marginVertical: 10,
  },
  instructionText: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 32,
    marginTop: 4,
    lineHeight: 17,
  },
  stationDirectorySection: {
    marginHorizontal: 16,
    marginTop: 16,
  },
  stationDropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  stationTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  stationTriggerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1D4ED8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stationDropdownTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  stationDropdownSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  stationList: {
    marginTop: 10,
    gap: 10,
  },
  stationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 12,
  },
  stationLogoWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stationLogoImg: {
    width: '100%',
    height: '100%',
  },
  stationInfo: {
    flex: 1,
    gap: 2,
  },
  stationNameText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  stationMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: 1,
  },
  stationAddressText: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 15,
    flex: 1,
  },
  stationPhoneText: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    marginTop: 2,
  },
  stationCallBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#16A34A',
    borderWidth: 1,
    borderColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelledNoticeBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: '#1C0A0A',
    borderWidth: 1.5,
    borderColor: '#7F1D1D',
    borderRadius: 14,
    padding: 14,
  },
  cancelledNoticeIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  cancelledNoticeTitle: {
    color: '#F87171',
    fontSize: 14,
    fontWeight: '900',
  },
  cancelledNoticeRef: {
    color: '#FDA4AF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    marginBottom: 6,
  },
  cancelledNoticeBody: {
    color: '#FECACA',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  cancelledNoticeActions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelledNoticeDismiss: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#7F1D1D',
  },
  cancelledNoticeDismissText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '700',
  },
  cancelledNoticeNewReport: {
    flex: 2,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#DC2626',
  },
  cancelledNoticeNewReportText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
});
