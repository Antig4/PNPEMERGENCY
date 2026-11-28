import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import {
  X,
  ShieldAlert,
  HeartPulse,
  Flame,
  Camera,
  Video,
  MapPin,
  CheckCircle2,
  FileText,
  Eye,
  Lock,
  Send,
  Navigation,
  Shield,
  Plus,
} from 'lucide-react-native';
import { LocationCoordinates } from '../types/location';
import { EmergencyCategory } from '../types/incident';
import { EmergencyCameraModal, CapturedEvidenceItem } from './EmergencyCameraModal';
import { EvidenceReviewModal } from './EvidenceReviewModal';

interface IncidentDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: {
    emergencyType: EmergencyCategory;
    description: string;
    photoUrl?: string;
    videoUrl?: string;
  }) => Promise<void>;
  location: LocationCoordinates | null;
  initialCategory?: EmergencyCategory;
  isSubmitting?: boolean;
}

interface CategoryConfig {
  label: EmergencyCategory;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ color: string; size: number }>;
  accentColor: string;
  bgSelected: string;
  borderSelected: string;
}

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    label: 'Crime / Police Emergency',
    title: 'Crime & Police Emergency',
    subtitle: 'Immediate law enforcement response, armed response, burglary or active threat',
    badge: 'PNP POLICE',
    icon: ShieldAlert,
    accentColor: '#3B82F6',
    bgSelected: 'rgba(30, 58, 138, 0.35)',
    borderSelected: '#3B82F6',
  },
  {
    label: 'Medical Emergency',
    title: 'Medical Emergency',
    subtitle: 'Urgent medical assistance, severe injury, trauma, cardiac or emergency triage',
    badge: 'EMS AMBULANCE',
    icon: HeartPulse,
    accentColor: '#EF4444',
    bgSelected: 'rgba(153, 27, 27, 0.35)',
    borderSelected: '#EF4444',
  },
  {
    label: 'Fire / Rescue',
    title: 'Fire & Rescue Emergency',
    subtitle: 'Active structure fire, trapped individuals, hazardous conditions or evacuation',
    badge: 'BFP RESCUE',
    icon: Flame,
    accentColor: '#F59E0B',
    bgSelected: 'rgba(180, 83, 9, 0.35)',
    borderSelected: '#F59E0B',
  },
];

export const IncidentDetailsModal: React.FC<IncidentDetailsModalProps> = ({
  visible,
  onClose,
  onSubmit,
  location,
  initialCategory = 'Crime / Police Emergency',
  isSubmitting = false,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<EmergencyCategory>(initialCategory);
  const [description, setDescription] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [evidenceItems, setEvidenceItems] = useState<CapturedEvidenceItem[]>([]);
  const [showCameraModal, setShowCameraModal] = useState<boolean>(false);
  const [showReviewModal, setShowReviewModal] = useState<boolean>(false);
  const [submittingLocal, setSubmittingLocal] = useState<boolean>(false);

  const handleConfirmEvidenceFromCamera = (items: CapturedEvidenceItem[]) => {
    setEvidenceItems(items);
    const photo = items.find((i) => i.type === 'photo');
    const video = items.find((i) => i.type === 'video');
    if (photo) setPhotoUrl(photo.uri);
    if (video) setVideoUrl(video.uri);
  };

  const handleRemoveEvidenceItem = (id: string) => {
    const updated = evidenceItems.filter((i) => i.id !== id);
    setEvidenceItems(updated);
    const photo = updated.find((i) => i.type === 'photo');
    const video = updated.find((i) => i.type === 'video');
    setPhotoUrl(photo ? photo.uri : null);
    setVideoUrl(video ? video.uri : null);
  };

  const handleSubmit = async () => {
    const trimmedDesc = description.trim();
    const hasEvidence = evidenceItems.length > 0 || Boolean(photoUrl) || Boolean(videoUrl);

    // Protocol: Citizen can submit with description and/or valid captured evidence.
    // A report without a description and without evidence is blocked with clear validation.
    if (!trimmedDesc && !hasEvidence) {
      Alert.alert(
        'Information Required',
        'Please describe the emergency situation or attach captured photo/video evidence before transmitting.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Camera', onPress: () => setShowCameraModal(true) },
        ]
      );
      return;
    }

    setSubmittingLocal(true);
    try {
      await onSubmit({
        emergencyType: selectedCategory,
        description: description.trim() || '',
        photoUrl: photoUrl || undefined,
        videoUrl: videoUrl || undefined,
      });
    } catch (e: any) {
      Alert.alert('Submission Error', e?.message || 'Failed to submit emergency report.');
    } finally {
      setSubmittingLocal(false);
    }
  };

  const isBusy = isSubmitting || submittingLocal;
  const hasEvidence = evidenceItems.length > 0 || Boolean(photoUrl) || Boolean(videoUrl);
  const totalEvidenceCount = evidenceItems.length || (photoUrl ? 1 : 0) + (videoUrl ? 1 : 0);

  return (
    <Modal visible={visible} animationType="fade" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Top Status Bar Accent */}
          <View style={styles.topAccentBar} />

          {/* Official PNP Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.pnpBadgeIcon}>
                <Shield color="#38BDF8" size={20} />
              </View>
              <View>
                <View style={styles.agencyTagRow}>
                  <Text style={styles.agencyTag}>PHILIPPINE NATIONAL POLICE</Text>
                  <View style={styles.liveTagBadge}>
                    <Text style={styles.liveTagText}>911 DIRECT</Text>
                  </View>
                </View>
                <Text style={styles.headerTitle}>Incident Details & Evidence</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              disabled={isBusy}
              style={styles.closeBtn}
              accessibilityLabel="Close Incident Form"
            >
              <X color="#94A3B8" size={18} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
          >
            {/* ── Section 1: Emergency Category ── */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>1. SELECT EMERGENCY CATEGORY</Text>
              <Text style={styles.requiredIndicator}>* MANDATORY</Text>
            </View>

            <View style={styles.categoriesContainer}>
              {CATEGORY_CONFIGS.map((cat) => {
                const isSelected = selectedCategory === cat.label;
                const IconComponent = cat.icon;
                return (
                  <TouchableOpacity
                    key={cat.label}
                    activeOpacity={0.8}
                    style={[
                      styles.categoryCard,
                      isSelected && {
                        backgroundColor: cat.bgSelected,
                        borderColor: cat.borderSelected,
                        shadowColor: cat.accentColor,
                        shadowOpacity: 0.25,
                        shadowRadius: 8,
                        shadowOffset: { width: 0, height: 2 },
                        elevation: 3,
                      },
                    ]}
                    onPress={() => setSelectedCategory(cat.label)}
                    disabled={isBusy}
                  >
                    <View
                      style={[
                        styles.categoryIconWrap,
                        {
                          backgroundColor: isSelected
                            ? cat.accentColor + '25'
                            : 'rgba(15, 23, 42, 0.7)',
                          borderColor: isSelected ? cat.accentColor : '#334155',
                        },
                      ]}
                    >
                      <IconComponent
                        color={isSelected ? cat.accentColor : '#94A3B8'}
                        size={20}
                      />
                    </View>

                    <View style={styles.categoryBody}>
                      <View style={styles.categoryTitleRow}>
                        <Text
                          style={[
                            styles.categoryTitle,
                            isSelected && { color: '#FFFFFF', fontWeight: '800' },
                          ]}
                        >
                          {cat.title}
                        </Text>
                        <View
                          style={[
                            styles.categoryBadge,
                            {
                              backgroundColor: isSelected
                                ? cat.accentColor + '20'
                                : 'rgba(51, 65, 85, 0.4)',
                              borderColor: isSelected
                                ? cat.accentColor + '60'
                                : '#334155',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.categoryBadgeText,
                              { color: isSelected ? cat.accentColor : '#64748B' },
                            ]}
                          >
                            {cat.badge}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.categorySubtitle} numberOfLines={2}>
                        {cat.subtitle}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.radioIndicator,
                        isSelected && {
                          borderColor: cat.accentColor,
                          backgroundColor: cat.accentColor,
                        },
                      ]}
                    >
                      {isSelected && <CheckCircle2 color="#FFFFFF" size={13} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ── Section 2: Situation Details ── */}
            <View style={[styles.sectionHeaderRow, { marginTop: 20 }]}>
              <View style={styles.labelWithIcon}>
                <FileText color="#94A3B8" size={14} />
                <Text style={styles.sectionLabel}>2. SITUATION DESCRIPTION</Text>
              </View>
              <View style={styles.optionalBadge}>
                <Text style={styles.optionalBadgeText}>OPTIONAL</Text>
              </View>
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.textArea}
                multiline
                numberOfLines={3}
                placeholder="Describe current situation, weapons, suspect appearance, or key landmarks to assist responders..."
                placeholderTextColor="#64748B"
                value={description}
                onChangeText={setDescription}
                editable={!isBusy}
              />
            </View>

            {/* ── Section 3: Verified Evidence Capture ── */}
            <View style={[styles.sectionHeaderRow, { marginTop: 20 }]}>
              <View style={styles.labelWithIcon}>
                <Camera color="#38BDF8" size={14} />
                <Text style={styles.sectionLabel}>3. MANDATORY VISUAL EVIDENCE</Text>
              </View>
              <View
                style={[
                  styles.evidenceStatusBadge,
                  hasEvidence ? styles.badgeSuccess : styles.badgeRequired,
                ]}
              >
                <Text
                  style={[
                    styles.evidenceStatusText,
                    hasEvidence ? styles.textSuccess : styles.textRequired,
                  ]}
                >
                  {hasEvidence ? `✓ ${totalEvidenceCount} ATTACHED` : 'REQUIRED'}
                </Text>
              </View>
            </View>

            {/* Evidence Card Container */}
            <View
              style={[
                styles.evidenceCard,
                hasEvidence && styles.evidenceCardAttached,
              ]}
            >
              {hasEvidence ? (
                <>
                  <View style={styles.attachedTopRow}>
                    <View style={styles.attachedTitleGroup}>
                      <View style={styles.verifiedIconWrap}>
                        <CheckCircle2 color="#10B981" size={16} />
                      </View>
                      <View>
                        <Text style={styles.attachedTitle}>
                          Verified Evidence Package Ready
                        </Text>
                        <Text style={styles.attachedSub}>
                          {totalEvidenceCount} file{totalEvidenceCount > 1 ? 's' : ''} cryptographically timestamped
                        </Text>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={styles.btnReviewEvidence}
                      onPress={() => setShowReviewModal(true)}
                      activeOpacity={0.7}
                    >
                      <Eye color="#38BDF8" size={14} />
                      <Text style={styles.btnReviewText}>REVIEW</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.evidenceChipsRow}>
                    {photoUrl && (
                      <View style={styles.evidenceChip}>
                        <Camera color="#10B981" size={14} />
                        <Text style={styles.evidenceChipText}>Photo Evidence</Text>
                      </View>
                    )}
                    {videoUrl && (
                      <View style={styles.evidenceChip}>
                        <Video color="#10B981" size={14} />
                        <Text style={styles.evidenceChipText}>Video Evidence</Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={styles.btnAddMoreEvidence}
                      onPress={() => setShowCameraModal(true)}
                    >
                      <Plus color="#94A3B8" size={13} />
                      <Text style={styles.btnAddMoreText}>Add More</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.evidencePromptRow}>
                    <View style={styles.evidenceCameraIcon}>
                      <Camera color="#38BDF8" size={22} />
                    </View>
                    <View style={styles.evidencePromptText}>
                      <Text style={styles.evidencePromptTitle}>
                        Capture Photo or Video
                      </Text>
                      <Text style={styles.evidencePromptSub}>
                        Mandatory under PNP protocol to authenticate incident and dispatch nearest unit.
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.launchCameraBtn}
                    onPress={() => setShowCameraModal(true)}
                    disabled={isBusy}
                    activeOpacity={0.85}
                  >
                    <Camera color="#FFFFFF" size={17} />
                    <Text style={styles.launchCameraBtnText}>
                      LAUNCH EVIDENCE CAMERA
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.protocolDisclaimerRow}>
                    <Lock color="#64748B" size={12} />
                    <Text style={styles.protocolDisclaimerText}>
                      Evidence is encrypted and watermarked with timestamp and GPS telemetry.
                    </Text>
                  </View>
                </>
              )}
            </View>

            {/* ── Section 4: Automated GPS Telemetry ── */}
            <View style={[styles.sectionHeaderRow, { marginTop: 20 }]}>
              <View style={styles.labelWithIcon}>
                <Navigation color="#10B981" size={14} />
                <Text style={styles.sectionLabel}>4. AUTOMATIC GPS TELEMETRY</Text>
              </View>
              <View style={styles.gpsFixBadge}>
                <View style={styles.greenPulseDot} />
                <Text style={styles.gpsFixText}>
                  {location ? 'LIVE SATELLITE FIX' : 'ACQUIRING...'}
                </Text>
              </View>
            </View>

            <View style={styles.telemetryCard}>
              <View style={styles.telemetryRow}>
                <View style={styles.telemetryIconBox}>
                  <MapPin color="#34D399" size={18} />
                </View>
                <View style={styles.telemetryDetails}>
                  <Text style={styles.telemetryCoordinates}>
                    {location
                      ? `${location.latitude.toFixed(6)}° N, ${location.longitude.toFixed(6)}° E`
                      : 'Acquiring satellite fix...'}
                  </Text>
                  <Text style={styles.telemetryAccuracy}>
                    {location
                      ? `Accuracy: ±${Math.round(location.accuracy || 10)}m • Auto-linked to Butuan Police Command`
                      : 'Connecting to device GPS sensor...'}
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>

          {/* ── Action Footer ── */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={[
                styles.submitBtn,
                isBusy && styles.submitBtnDisabled,
                !hasEvidence && styles.submitBtnDimmed,
              ]}
              onPress={handleSubmit}
              disabled={isBusy}
              activeOpacity={0.85}
            >
              {isBusy ? (
                <View style={styles.submittingRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.submitBtnText}>
                    TRANSMITTING TO PNP DISPATCH...
                  </Text>
                </View>
              ) : (
                <View style={styles.submitRow}>
                  <Send color="#FFFFFF" size={18} />
                  <Text style={styles.submitBtnText}>
                    TRANSMIT EMERGENCY REPORT
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <Text style={styles.footerWatermark}>
              PHILIPPINE NATIONAL POLICE • BUTUAN CITY POLICE OFFICE (BCPO) E-DISPATCH
            </Text>
          </View>
        </View>
      </View>

      {/* Emergency Evidence Camera Modal */}
      <EmergencyCameraModal
        visible={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onConfirmEvidence={handleConfirmEvidenceFromCamera}
        location={location}
        existingEvidence={evidenceItems}
      />

      {/* Evidence Review Modal */}
      <EvidenceReviewModal
        visible={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        onConfirm={() => setShowReviewModal(false)}
        onAddMore={() => {
          setShowReviewModal(false);
          setShowCameraModal(true);
        }}
        onRemoveItem={handleRemoveEvidenceItem}
        evidenceItems={evidenceItems}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    justifyContent: Platform.OS === 'web' ? 'center' : 'flex-end',
    alignItems: Platform.OS === 'web' ? 'center' : 'stretch',
    padding: Platform.OS === 'web' ? 16 : 0,
  },
  container: {
    backgroundColor: '#0B1120',
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 580 : '100%',
    maxHeight: Platform.OS === 'web' ? '92%' : '90%',
    borderRadius: Platform.OS === 'web' ? 20 : 24,
    borderBottomLeftRadius: Platform.OS === 'web' ? 20 : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? 20 : 0,
    borderWidth: 1,
    borderColor: '#1E293B',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.6,
    shadowRadius: 32,
    elevation: 20,
  },
  topAccentBar: {
    height: 3,
    backgroundColor: '#2563EB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pnpBadgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  agencyTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  agencyTag: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  liveTagBadge: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  liveTagText: {
    color: '#F87171',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  scrollContainer: {
    paddingVertical: 16,
    paddingBottom: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  labelWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  requiredIndicator: {
    color: '#EF4444',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  optionalBadge: {
    backgroundColor: 'rgba(100, 116, 139, 0.2)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#334155',
  },
  optionalBadgeText: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '800',
  },
  categoriesContainer: {
    gap: 8,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    gap: 12,
  },
  categoryIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryBody: {
    flex: 1,
  },
  categoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  categoryTitle: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  categorySubtitle: {
    color: '#64748B',
    fontSize: 11,
    lineHeight: 15,
  },
  radioIndicator: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B1120',
  },
  inputWrapper: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 12,
  },
  textArea: {
    color: '#F8FAFC',
    fontSize: 13,
    minHeight: 70,
    textAlignVertical: 'top',
    lineHeight: 18,
  },
  evidenceStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgeRequired: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  badgeSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  evidenceStatusText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  textRequired: {
    color: '#F87171',
  },
  textSuccess: {
    color: '#34D399',
  },
  evidenceCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  evidenceCardAttached: {
    borderColor: 'rgba(16, 185, 129, 0.4)',
    backgroundColor: 'rgba(6, 78, 59, 0.15)',
  },
  evidencePromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  evidenceCameraIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  evidencePromptText: {
    flex: 1,
  },
  evidencePromptTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  evidencePromptSub: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 15,
  },
  launchCameraBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1E3A8A',
    borderWidth: 1,
    borderColor: '#3B82F6',
    paddingVertical: 12,
    borderRadius: 10,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  launchCameraBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  protocolDisclaimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    justifyContent: 'center',
  },
  protocolDisclaimerText: {
    color: '#64748B',
    fontSize: 10,
  },
  attachedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  attachedTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  verifiedIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachedTitle: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '800',
  },
  attachedSub: {
    color: '#6EE7B7',
    fontSize: 10,
  },
  btnReviewEvidence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  btnReviewText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
  },
  evidenceChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  evidenceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  evidenceChipText: {
    color: '#A7F3D0',
    fontSize: 11,
    fontWeight: '700',
  },
  btnAddMoreEvidence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnAddMoreText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
  },
  gpsFixBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  greenPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  gpsFixText: {
    color: '#34D399',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  telemetryCard: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 12,
    padding: 12,
  },
  telemetryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  telemetryIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  telemetryDetails: {
    flex: 1,
  },
  telemetryCoordinates: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 0.2,
  },
  telemetryAccuracy: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 2,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    backgroundColor: '#0F172A',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    gap: 8,
  },
  submitBtn: {
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 4,
  },
  submitBtnDisabled: {
    backgroundColor: '#334155',
    borderColor: '#475569',
    shadowOpacity: 0,
    elevation: 0,
  },
  submitBtnDimmed: {
    backgroundColor: '#B91C1C',
  },
  submitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submittingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  footerWatermark: {
    color: '#475569',
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
});
