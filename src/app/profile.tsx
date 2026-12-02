import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  User,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Pencil,
  Save,
  X,
  Shield,
  LogOut,
  FileText,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { usePatrolAuth } from '../context/PatrolAuthContext';
import { useRoleGuard } from '../hooks/useRoleGuard';
import { formatDate } from '../utils/formatters';
import { validateFullName, validateMobileNumber, validateEmail, validatePassword } from '../utils/validation';

import { handleSafeBack } from '../utils/navigation';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, updateProfile, logout: citizenLogout } = useAuth();
  const { logout: patrolLogout } = usePatrolAuth();
  // Enforce CITIZEN-only access
  useRoleGuard('CITIZEN');

  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [generalError, setGeneralError] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [fullName, setFullName] = useState<string>('');
  const [mobileNumber, setMobileNumber] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  const handleOpenEdit = () => {
    setFullName(user?.fullName || '');
    setMobileNumber(user?.mobileNumber || '');
    setEmail(user?.email || '');
    setPassword('');
    setShowPassword(false);
    setFieldErrors({});
    setGeneralError('');
    setSuccessMsg('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setPassword('');
    setShowPassword(false);
    setFieldErrors({});
    setGeneralError('');
  };

  const handleSaveProfile = async () => {
    setGeneralError('');
    const errs: Record<string, string> = {};

    const nameErr = validateFullName(fullName);
    if (nameErr) errs.fullName = nameErr;

    const phoneErr = validateMobileNumber(mobileNumber);
    if (phoneErr) errs.mobileNumber = phoneErr;

    const emailErr = validateEmail(email);
    if (emailErr) errs.email = emailErr;

    if (password.trim()) {
      const passErr = validatePassword(password.trim());
      if (passErr) errs.password = passErr;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        mobileNumber: mobileNumber.trim(),
        email: email.trim(),
        ...(password.trim() ? { password: password.trim() } : {}),
      });
      setIsEditing(false);
      setPassword('');
      setShowPassword(false);
      setSuccessMsg('Your profile information has been updated.');
    } catch (err: any) {
      const serverErrors = err?.data?.errors;
      if (serverErrors && typeof serverErrors === 'object') {
        const mapped: Record<string, string> = {};
        if (serverErrors.full_name?.[0]) mapped.fullName = serverErrors.full_name[0];
        if (serverErrors.mobile_number?.[0]) mapped.mobileNumber = serverErrors.mobile_number[0];
        if (serverErrors.email?.[0]) mapped.email = serverErrors.email[0];
        if (serverErrors.password?.[0]) mapped.password = serverErrors.password[0];
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
        } else {
          setGeneralError(err?.message || 'Failed to update profile.');
        }
      } else {
        setGeneralError(err?.message || 'Failed to update profile.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      await citizenLogout();
      await patrolLogout();
    } catch (e) {
      console.warn('[ProfileScreen] Logout error:', e);
    } finally {
      setIsLoggingOut(false);
      router.replace('/login');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => handleSafeBack(router, '/home')}>
          <ArrowLeft color="#94A3B8" size={22} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Citizen Profile</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          {/* User Badge Card */}
          <View style={styles.userCard}>
            <View style={styles.avatarCircle}>
              <User color="#3B82F6" size={38} />
            </View>
            <Text style={styles.userName}>{user?.fullName || 'Citizen User'}</Text>
            <Text style={styles.userRole}>REGISTERED CITIZEN</Text>
            <View style={styles.idChip}>
              <Text style={styles.idChipText}>ACCOUNT ID: {user?.id || 'CIT-88219'}</Text>
            </View>
          </View>

          {successMsg ? (
            <View style={styles.successBanner}>
              <CheckCircle2 color="#34D399" size={18} />
              <Text style={styles.successBannerText}>{successMsg}</Text>
              <TouchableOpacity onPress={() => setSuccessMsg('')}>
                <X color="#6EE7B7" size={16} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Account Details Group */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>ACCOUNT INFORMATION</Text>
              {!isEditing && (
                <TouchableOpacity style={styles.editBtn} onPress={handleOpenEdit}>
                  <Pencil color="#60A5FA" size={13} />
                  <Text style={styles.editBtnText}>Edit</Text>
                </TouchableOpacity>
              )}
            </View>

            {!isEditing ? (
              <>
                <View style={styles.infoRow}>
                  <User color="#64748B" size={18} />
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Full Name</Text>
                    <Text style={styles.infoVal}>{user?.fullName || 'Juan dela Cruz'}</Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <Phone color="#64748B" size={18} />
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Mobile Contact</Text>
                    <Text style={styles.infoVal}>{user?.mobileNumber || '0917 123 4567'}</Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <Mail color="#64748B" size={18} />
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Email Address</Text>
                    <Text style={styles.infoVal}>{user?.email || 'juan.delacruz@example.com'}</Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <Lock color="#64748B" size={18} />
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Password</Text>
                    <Text style={styles.infoValMuted}>••••••••••••</Text>
                  </View>
                </View>

                <View style={styles.infoRowNoBorder}>
                  <Shield color="#64748B" size={18} />
                  <View style={styles.infoCol}>
                    <Text style={styles.infoLabel}>Registration Date</Text>
                    <Text style={styles.infoVal}>
                      {user?.createdAt ? formatDate(user.createdAt) : 'Aug 23, 2026'}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.editForm}>
                {generalError ? (
                  <View style={styles.errorBanner}>
                    <AlertCircle color="#FCA5A5" size={16} />
                    <Text style={styles.errorBannerText}>{generalError}</Text>
                  </View>
                ) : null}

                {/* Full Name */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>Full Name</Text>
                  <View style={[styles.inputWrapper, fieldErrors.fullName && styles.inputWrapperError]}>
                    <User color="#64748B" size={16} />
                    <TextInput
                      style={styles.textInput}
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Juan dela Cruz"
                      placeholderTextColor="#64748B"
                      autoCapitalize="words"
                    />
                  </View>
                  {fieldErrors.fullName ? <Text style={styles.fieldError}>{fieldErrors.fullName}</Text> : null}
                </View>

                {/* Mobile Contact */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>Mobile Contact</Text>
                  <View style={[styles.inputWrapper, fieldErrors.mobileNumber && styles.inputWrapperError]}>
                    <Phone color="#64748B" size={16} />
                    <TextInput
                      style={styles.textInput}
                      value={mobileNumber}
                      onChangeText={setMobileNumber}
                      placeholder="09171234567"
                      placeholderTextColor="#64748B"
                      keyboardType="phone-pad"
                    />
                  </View>
                  {fieldErrors.mobileNumber ? (
                    <Text style={styles.fieldError}>{fieldErrors.mobileNumber}</Text>
                  ) : null}
                </View>

                {/* Email Address */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>Email Address</Text>
                  <View style={[styles.inputWrapper, fieldErrors.email && styles.inputWrapperError]}>
                    <Mail color="#64748B" size={16} />
                    <TextInput
                      style={styles.textInput}
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com"
                      placeholderTextColor="#64748B"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  {fieldErrors.email ? <Text style={styles.fieldError}>{fieldErrors.email}</Text> : null}
                </View>

                {/* Password */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>Password (Optional)</Text>
                  <View style={[styles.inputWrapper, fieldErrors.password && styles.inputWrapperError]}>
                    <Lock color="#64748B" size={16} />
                    <TextInput
                      style={styles.textInput}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Leave blank to keep current password"
                      placeholderTextColor="#64748B"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity onPress={() => setShowPassword((prev) => !prev)}>
                      {showPassword ? <EyeOff color="#94A3B8" size={18} /> : <Eye color="#94A3B8" size={18} />}
                    </TouchableOpacity>
                  </View>
                  {fieldErrors.password ? <Text style={styles.fieldError}>{fieldErrors.password}</Text> : null}
                </View>

                {/* Actions */}
                <View style={styles.editActionsRow}>
                  <TouchableOpacity
                    style={[styles.btnCancel, isSaving && { opacity: 0.6 }]}
                    onPress={handleCancelEdit}
                    disabled={isSaving}
                  >
                    <X color="#CBD5E1" size={16} />
                    <Text style={styles.btnCancelText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.btnSave, isSaving && { opacity: 0.6 }]}
                    onPress={handleSaveProfile}
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Save color="#FFFFFF" size={16} />
                    )}
                    <Text style={styles.btnSaveText}>{isSaving ? 'Saving...' : 'Save Changes'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* System & Dispatch Disclaimer */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeaderStandalone}>PUBLIC SAFETY SYSTEM</Text>

            <View style={styles.noticeBox}>
              <CheckCircle2 color="#10B981" size={18} />
              <View style={{ flex: 1 }}>
                <Text style={styles.noticeTitle}>Session Security Enabled</Text>
                <Text style={styles.noticeText}>
                  Your session is safely stored in mobile SecureStore. You do not need to re-login during emergencies.
                </Text>
              </View>
            </View>

            <View style={styles.noticeBoxWarning}>
              <FileText color="#F59E0B" size={18} />
              <View style={{ flex: 1 }}>
                <Text style={styles.noticeTitleWarning}>PNP GIS Dispatch Protocol</Text>
                <Text style={styles.noticeTextWarning}>
                  Emergency location reports are dispatched to BCPO Station 1 & nearest available patrol units. False reports are audited.
                </Text>
              </View>
            </View>
          </View>

          {/* Logout Button */}
          <TouchableOpacity
            style={[styles.btnLogout, isLoggingOut && { opacity: 0.6 }]}
            onPress={handleLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? (
              <ActivityIndicator size="small" color="#FCA5A5" />
            ) : (
              <LogOut color="#EF4444" size={18} />
            )}
            <Text style={styles.btnLogoutText}>
              {isLoggingOut ? 'LOGGING OUT...' : 'LOGOUT ACCOUNT'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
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
    fontWeight: '800',
  },
  container: {
    padding: 16,
    paddingBottom: 30,
  },
  userCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 2,
    borderColor: '#3B82F6',
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
  userRole: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },
  idChip: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  idChipText: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  sectionHeader: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sectionHeaderStandalone: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
  },
  editBtnText: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '800',
  },
  infoValMuted: {
    color: '#94A3B8',
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
    letterSpacing: 2,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  successBannerText: {
    flex: 1,
    color: '#6EE7B7',
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '600',
  },
  editForm: {
    gap: 12,
  },
  fieldGroup: {
    gap: 6,
  },
  inputLabel: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 11 : 4,
  },
  inputWrapperError: {
    borderColor: '#EF4444',
  },
  textInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  fieldError: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '600',
  },
  editActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  btnCancel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  btnCancelText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '700',
  },
  btnSave: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#2563EB',
  },
  btnSaveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    gap: 12,
  },
  infoRowNoBorder: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  infoCol: {
    flex: 1,
  },
  infoLabel: {
    color: '#64748B',
    fontSize: 11,
  },
  infoVal: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#064E3B',
    borderColor: '#059669',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    gap: 10,
  },
  noticeTitle: {
    color: '#A7F3D0',
    fontSize: 12,
    fontWeight: '700',
  },
  noticeText: {
    color: '#D1FAE5',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  noticeBoxWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#2D1B0D',
    borderColor: '#78350F',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 10,
  },
  noticeTitleWarning: {
    color: '#FCD34D',
    fontSize: 12,
    fontWeight: '700',
  },
  noticeTextWarning: {
    color: '#FEF3C7',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  btnLogout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#450A0A',
    borderColor: '#991B1B',
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
    marginTop: 8,
  },
  btnLogoutText: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
