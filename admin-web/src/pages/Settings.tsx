import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Header } from '../components/Header';
import {
  Archive,
  Building2,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { settingsService } from '../services/settingsService';
import { incidentService } from '../services/incidentService';
import { CommandCenterProfile, Incident } from '../types';

const DEFAULT_COMMAND_CENTER_LOGO = '/stations/command-center.png';

type SettingsTab = 'info' | 'archive';

export const Settings: React.FC = () => {
  const { user, updateUserSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab: SettingsTab = searchParams.get('tab') === 'archive' ? 'archive' : 'info';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Sync tab with URL query param when navigated from Incidents
  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'archive') {
      setActiveTab('archive');
    } else if (paramTab === 'info') {
      setActiveTab('info');
    }
  }, [searchParams]);

  const handleSelectTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // ── Command Center Information State ───────────────────────────
  const [profile, setProfile] = useState<CommandCenterProfile>({
    id: '1',
    name: 'Butuan City Police Office - Command Center',
    code: 'BCPO-CC',
    address: 'J. Rosales Ave., Brgy. Libertad, Butuan City',
    contactNumber: '09985987292',
    email: user?.email || 'admin@emergencylink.ph',
    logoUrl: null,
  });
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [pendingLogoDataUrl, setPendingLogoDataUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncFormFromProfile = (data: CommandCenterProfile) => {
    setName(data.name);
    setCode(data.code);
    setAddress(data.address);
    setContactNumber(data.contactNumber);
    setEmail(data.email || user?.email || '');
    setPassword('');
    setShowPassword(false);
    setLogoPreview(data.logoUrl || null);
    setPendingLogoDataUrl(null);
  };

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const data = await settingsService.getCommandCenterProfile();
      setProfile(data);
      syncFormFromProfile(data);
    } catch (err: any) {
      setProfileError(err?.response?.data?.message || err?.message || 'Failed to load Command Center information.');
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  // ── Archived Incidents State ──────────────────────────────────
  const [archivedIncidents, setArchivedIncidents] = useState<Incident[]>([]);
  const [loadingArchive, setLoadingArchive] = useState(true);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveBanner, setArchiveBanner] = useState('');
  const [archiveError, setArchiveError] = useState('');
  const [processingArchiveId, setProcessingArchiveId] = useState<string | null>(null);
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState<Incident | null>(null);

  const loadArchivedIncidents = useCallback(async (search?: string) => {
    setLoadingArchive(true);
    setArchiveError('');
    try {
      const items = await incidentService.getArchivedIncidents(search);
      setArchivedIncidents(items);
    } catch (err: any) {
      setArchiveError(err?.response?.data?.message || err?.message || 'Failed to load archived records.');
    } finally {
      setLoadingArchive(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    loadArchivedIncidents();
  }, [loadProfile, loadArchivedIncidents]);

  const handleStartEdit = () => {
    syncFormFromProfile(profile);
    setProfileError('');
    setProfileSuccess('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    syncFormFromProfile(profile);
    setProfileError('');
    setIsEditing(false);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setProfileError('Please select a valid PNG, JPG, or WebP image file.');
      return;
    }

    if (file.size > 2.5 * 1024 * 1024) {
      setProfileError('Logo image must be smaller than 2.5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        setLogoPreview(result);
        setPendingLogoDataUrl(result);
        setProfileError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    if (!name.trim() || !code.trim() || !address.trim() || !contactNumber.trim() || !email.trim()) {
      setProfileError('Command Center Name, Code, Address, Contact Number, and Email / Username are required.');
      return;
    }

    if (password.trim() && password.trim().length < 6) {
      setProfileError('New password must be at least 6 characters long.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await settingsService.updateCommandCenterProfile({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: address.trim(),
        contactNumber: contactNumber.trim(),
        email: email.trim(),
        ...(password.trim() ? { password: password.trim() } : {}),
        ...(pendingLogoDataUrl ? { logo: pendingLogoDataUrl } : {}),
      });
      setProfile(updated);
      syncFormFromProfile(updated);
      updateUserSession({ email: updated.email });
      setIsEditing(false);
      setProfileSuccess('Command Center information and credentials saved successfully.');
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        Object.values(err?.response?.data?.errors || {})?.flat()?.[0] ||
        err?.message ||
        'Failed to save Command Center information.';
      setProfileError(String(msg));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRestore = async (inc: Incident) => {
    setProcessingArchiveId(inc.id);
    setArchiveError('');
    setArchiveBanner('');
    try {
      await incidentService.restoreIncident(inc.id);
      setArchivedIncidents((prev) => prev.filter((item) => item.id !== inc.id));
      setArchiveBanner(`Incident ${inc.referenceNumber} restored to active Incident Records.`);
    } catch (err: any) {
      setArchiveError(err?.response?.data?.message || err?.message || 'Failed to restore incident.');
    } finally {
      setProcessingArchiveId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!confirmPermanentDelete) return;
    const target = confirmPermanentDelete;
    setProcessingArchiveId(target.id);
    setArchiveError('');
    setArchiveBanner('');
    try {
      await incidentService.forceDeleteIncident(target.id);
      setArchivedIncidents((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmPermanentDelete(null);
      setArchiveBanner(`Incident ${target.referenceNumber} permanently deleted from the database.`);
    } catch (err: any) {
      setArchiveError(err?.response?.data?.message || err?.message || 'Failed to delete record permanently.');
    } finally {
      setProcessingArchiveId(null);
    }
  };

  const filteredArchived = archivedIncidents.filter((inc) => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      inc.referenceNumber.toLowerCase().includes(q) ||
      inc.emergencyType.toLowerCase().includes(q) ||
      (inc.citizenName || '').toLowerCase().includes(q) ||
      (inc.assignedStationName || '').toLowerCase().includes(q)
    );
  });

  const displayLogo = logoPreview || profile.logoUrl || DEFAULT_COMMAND_CENTER_LOGO;

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-950">
      <Header
        title="Command Center Settings"
        subtitle="Command Center Profile Details & Archived Incident Records"
      />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <button
              onClick={() => handleSelectTab('info')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                activeTab === 'info'
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Command Center Information</span>
            </button>

            <button
              onClick={() => handleSelectTab('archive')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                activeTab === 'archive'
                  ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/25'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
              }`}
            >
              <Archive className="w-4 h-4" />
              <span>Archive</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === 'archive'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {archivedIncidents.length}
              </span>
            </button>
          </div>

          {/* TAB 1: COMMAND CENTER INFORMATION (no LocationPickerMap) */}
          {activeTab === 'info' && (
            <div className="space-y-6">
              {profileSuccess && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{profileSuccess}</span>
                  </div>
                  <button onClick={() => setProfileSuccess('')} className="text-emerald-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {profileError && (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold">
                  <span>{profileError}</span>
                  <button onClick={() => setProfileError('')} className="text-rose-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Admin Account Summary Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 h-fit">
                  <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
                    <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
                      <UserIcon className="w-6 h-6 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-white truncate">
                        {user?.fullName || user?.full_name || 'Command Center Admin'}
                      </h3>
                      <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-500/15 text-blue-400 border border-blue-500/30">
                        <Shield className="w-2.5 h-2.5" />
                        {user?.role || 'ADMIN'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5" /> Email
                      </span>
                      <span className="text-white font-semibold truncate max-w-[170px]">{user?.email || '—'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Account Status</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {user?.status || 'ACTIVE'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Jurisdiction</span>
                      <span className="text-blue-300 font-bold">Citywide (BCPO)</span>
                    </div>
                  </div>
                </div>

                {/* Editable Command Center Information Card (without LocationPickerMap) */}
                <form
                  onSubmit={handleSaveProfile}
                  className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
                    <div className="flex items-center gap-4">
                      <div className="relative group">
                        <div className="w-20 h-20 rounded-2xl bg-slate-950 border border-blue-500/30 p-1.5 flex items-center justify-center overflow-hidden shadow-lg shadow-blue-500/10">
                          <img
                            src={displayLogo}
                            alt={profile.name}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = DEFAULT_COMMAND_CENTER_LOGO;
                            }}
                          />
                        </div>
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white border-2 border-slate-900 flex items-center justify-center shadow-lg transition-colors"
                            title="Change Command Center Logo"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                        )}
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleLogoFileChange}
                          className="hidden"
                        />
                      </div>

                      <div>
                        <p className="text-[11px] font-black uppercase tracking-wider text-blue-400">
                          Command Center Information
                        </p>
                        <h2 className="text-lg font-black text-white mt-0.5">
                          {loadingProfile ? 'Loading...' : profile.name}
                        </h2>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-mono font-bold text-slate-300">
                            {profile.code}
                          </span>
                          {isEditing && (
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="text-[11px] font-bold text-blue-400 hover:text-blue-300 underline"
                            >
                              Upload New Logo
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={handleStartEdit}
                        disabled={loadingProfile}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Information</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          disabled={savingProfile}
                          className="px-3.5 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-bold transition-colors disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Form / View Fields — exact Command Center fields without LocationPickerMap */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                        Command Center Name
                      </label>
                      {isEditing ? (
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 focus:outline-none text-sm text-white font-semibold"
                        />
                      ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-white font-semibold">
                          {profile.name}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                        Command Center Code
                      </label>
                      {isEditing ? (
                        <input
                          type="text"
                          value={code}
                          onChange={(e) => setCode(e.target.value.toUpperCase())}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 focus:outline-none text-sm text-white font-mono font-bold uppercase"
                        />
                      ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-white font-mono font-bold">
                          {profile.code}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        Contact Number
                      </label>
                      {isEditing ? (
                        <input
                          type="text"
                          value={contactNumber}
                          onChange={(e) => setContactNumber(e.target.value)}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 focus:outline-none text-sm text-white font-semibold"
                        />
                      ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-white font-semibold">
                          {profile.contactNumber}
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        Complete Address
                      </label>
                      {isEditing ? (
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 focus:outline-none text-sm text-white font-semibold"
                        />
                      ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-slate-200 font-medium">
                          {profile.address}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-500" />
                        Email / Username
                      </label>
                      {isEditing ? (
                        <input
                          type="text"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@emergencylink.ph"
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 focus:outline-none text-sm text-white font-mono"
                        />
                      ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-slate-200 font-mono truncate">
                          {profile.email || user?.email || '—'}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                        Password
                      </label>
                      {isEditing ? (
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Leave blank to keep current"
                            autoComplete="new-password"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-blue-500 focus:outline-none text-sm text-white font-mono placeholder-slate-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-sm text-slate-400 font-mono tracking-widest">
                          ••••••••••••
                        </div>
                      )}
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 2: ARCHIVED INCIDENT RECORDS */}
          {activeTab === 'archive' && (
            <div className="space-y-4">
              {archiveBanner && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{archiveBanner}</span>
                  </div>
                  <button onClick={() => setArchiveBanner('')} className="text-emerald-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {archiveError && (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-bold">
                  <span>{archiveError}</span>
                  <button onClick={() => setArchiveError('')} className="text-rose-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Search & Controls */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={(e) => setArchiveSearch(e.target.value)}
                    placeholder="Search archived incident by Reference #, Type, Citizen, or Station..."
                    className="bg-transparent border-none text-xs text-white focus:outline-none w-full placeholder-slate-500"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold text-slate-400">
                    {filteredArchived.length} archived {filteredArchived.length === 1 ? 'record' : 'records'}
                  </span>
                  <button
                    onClick={() => loadArchivedIncidents()}
                    disabled={loadingArchive}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingArchive ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* Archived Records Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
                {loadingArchive ? (
                  <div className="p-12 text-center text-slate-400 text-xs font-semibold">
                    Loading archived incident records...
                  </div>
                ) : filteredArchived.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mx-auto text-slate-500">
                      <Archive className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-slate-300">No archived incident records</p>
                    <p className="text-xs text-slate-500">
                      Resolved or cancelled incidents archived from the Incidents feed appear here for restore or permanent deletion.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-900/50 text-[11px] font-black text-slate-400 uppercase tracking-wider">
                          <th className="py-3.5 px-5">Reference</th>
                          <th className="py-3.5 px-4">Type & Citizen</th>
                          <th className="py-3.5 px-4">Assigned Unit</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4">Archived Date</th>
                          <th className="py-3.5 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 text-xs">
                        {filteredArchived.map((inc) => {
                          const isBusy = processingArchiveId === inc.id;
                          return (
                            <tr key={inc.id} className="hover:bg-slate-800/30 transition-colors">
                              <td className="py-4 px-5 font-black text-white">
                                <div className="flex items-center gap-2">
                                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                                  <span>{inc.referenceNumber}</span>
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <p className="font-bold text-slate-200">{inc.emergencyType}</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {inc.citizenName} ({inc.citizenMobile})
                                </p>
                              </td>
                              <td className="py-4 px-4">
                                <p className="font-semibold text-white">{inc.assignedStationName || 'Unassigned Station'}</p>
                                <p className="text-[11px] text-slate-400">{inc.assignedPatrolName || 'No Patrol Assigned'}</p>
                              </td>
                              <td className="py-4 px-4">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${
                                    inc.status === 'RESOLVED'
                                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                      : 'bg-slate-700/40 text-slate-300 border-slate-600/40'
                                  }`}
                                >
                                  {inc.status}
                                </span>
                              </td>
                              <td className="py-4 px-4 text-slate-400 font-mono text-[11px]">
                                {inc.archivedAt
                                  ? new Date(inc.archivedAt).toLocaleString()
                                  : new Date(inc.reportedAt).toLocaleDateString()}
                              </td>
                              <td className="py-4 px-5 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleRestore(inc)}
                                    disabled={isBusy}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 font-bold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>{isBusy ? 'Processing...' : 'Restore'}</span>
                                  </button>

                                  <button
                                    onClick={() => setConfirmPermanentDelete(inc)}
                                    disabled={isBusy}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 font-bold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Permanently</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Permanent Delete Confirmation Modal inside Archive Tab */}
      {confirmPermanentDelete && (
        <div className="fixed inset-0 z-[10005] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-700/50 rounded-2xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h4 className="text-sm font-black text-white">DELETE RECORD PERMANENTLY</h4>
                <p className="text-xs text-rose-400 font-mono">{confirmPermanentDelete.referenceNumber}</p>
              </div>
            </div>

            <div className="bg-rose-900/20 border border-rose-700/40 rounded-xl p-3">
              <p className="text-xs text-rose-300 font-semibold">This action is PERMANENT and cannot be undone.</p>
              <p className="text-xs text-slate-400 mt-1">
                The archived incident record, GPS logs, and status history will be permanently erased from the database.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setConfirmPermanentDelete(null)}
                disabled={processingArchiveId === confirmPermanentDelete.id}
                className="flex-1 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-colors"
              >
                CANCEL
              </button>
              <button
                onClick={handlePermanentDelete}
                disabled={processingArchiveId === confirmPermanentDelete.id}
                className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-black transition-colors disabled:opacity-50"
              >
                {processingArchiveId === confirmPermanentDelete.id ? 'DELETING...' : 'DELETE PERMANENTLY'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
