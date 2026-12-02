import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from '../components/Header';
import { LocationPickerMap } from '../components/LocationPickerMap';
import { useAuth } from '../context/AuthContext';
import { stationService } from '../services/stationService';
import { getStationLogo } from '../utils/stationLogo';
import {
  Building2,
  Phone,
  MapPin,
  RefreshCw,
  Pencil,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Save,
  Mail,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';

export const StationProfile: React.FC = () => {
  const { user, updateStationSession } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    station_name: '',
    station_code: '',
    address: '',
    email: '',
    password: '',
    contact_number: '',
    latitude: '8.9475',
    longitude: '125.5406',
    logo_data: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fetchProfile = useCallback(async () => {
    try {
      const data = await stationService.getProfile();
      setProfile(data);
    } catch (e) {
      console.error('Failed to fetch station profile:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const station = profile?.station || user?.station;

  const openEditMode = () => {
    if (!station) return;
    setFeedback(null);
    setFieldErrors({});
    setShowPassword(false);
    setForm({
      station_name: station.station_name || station.name || '',
      station_code: station.station_code || '',
      address: station.address || '',
      email: profile?.user?.email || user?.email || '',
      password: '',
      contact_number: station.contact_number || '',
      latitude: station.latitude !== undefined && station.latitude !== null ? String(station.latitude) : '8.9475',
      longitude: station.longitude !== undefined && station.longitude !== null ? String(station.longitude) : '125.5406',
      logo_data: '',
    });
    setIsEditing(true);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFieldErrors((prev) => ({ ...prev, logo_data: 'Please choose a PNG, JPG, WEBP, or GIF image file.' }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({ ...prev, logo_data: 'Logo file size must be 5 MB or less.' }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.logo_data;
          return next;
        });
        setForm((prev) => ({ ...prev, logo_data: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.station_name.trim()) errs.station_name = 'Station name is required';
    if (!form.station_code.trim()) {
      errs.station_code = 'Station code is required';
    } else if (!/^[A-Za-z0-9-_]+$/.test(form.station_code.trim())) {
      errs.station_code = 'Only letters, numbers, hyphens, and underscores are allowed';
    }
    if (!form.address.trim()) errs.address = 'Address is required';
    if (!form.email.trim()) errs.email = 'Email / Username is required';
    if (form.password.trim() && form.password.trim().length < 6) {
      errs.password = 'New password must be at least 6 characters';
    }
    if (!form.contact_number.trim()) errs.contact_number = 'Contact number is required';

    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!form.latitude.trim() || isNaN(lat) || lat < -90 || lat > 90) {
      errs.latitude = 'Valid latitude (-90 to 90) is required';
    }
    if (!form.longitude.trim() || isNaN(lng) || lng < -180 || lng > 180) {
      errs.longitude = 'Valid longitude (-180 to 180) is required';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    setFeedback(null);
    try {
      const updated = await stationService.updateProfile({
        station_name: form.station_name.trim(),
        station_code: form.station_code.trim().toUpperCase(),
        address: form.address.trim(),
        email: form.email.trim(),
        ...(form.password.trim() ? { password: form.password.trim() } : {}),
        contact_number: form.contact_number.trim(),
        latitude: parseFloat(form.latitude),
        longitude: parseFloat(form.longitude),
        ...(form.logo_data ? { logo_data: form.logo_data } : {}),
      });

      setProfile(updated);
      if (updated?.station) {
        updateStationSession(updated.station, updated.user ? {
          fullName: updated.user.full_name || user?.fullName,
          full_name: updated.user.full_name || user?.full_name,
          email: updated.user.email || user?.email,
        } : undefined);
      }
      setIsEditing(false);
      setFeedback({ type: 'success', message: 'Station profile and logo updated successfully.' });
    } catch (err: any) {
      const resp = err?.response?.data;
      if (resp?.errors) {
        const flat: Record<string, string> = {};
        for (const [k, v] of Object.entries(resp.errors)) {
          flat[k] = Array.isArray(v) ? v[0] : String(v);
        }
        setFieldErrors(flat);
      } else {
        setFeedback({
          type: 'error',
          message: resp?.message || err?.message || 'Failed to save station profile changes.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const displayedLogo = getStationLogo(
    isEditing ? form.station_code : station?.station_code,
    isEditing ? form.station_name : station?.station_name || station?.name,
    isEditing && form.logo_data ? form.logo_data : station?.logo_url
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-950">
      <Header title="Station Profile" subtitle="Station information and assignment" />
      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        ) : (
          <div className="max-w-2xl space-y-5">
            {feedback && (
              <div
                className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center gap-2.5 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {/* Officer Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-black text-lg">
                  {user?.fullName?.substring(0, 2).toUpperCase() || 'ST'}
                </div>
                <div>
                  <h2 className="text-lg font-black text-white">{user?.fullName}</h2>
                  <p className="text-sm text-indigo-400 font-bold">Station Officer</p>
                  <p className="text-xs text-slate-500 font-mono">{user?.email}</p>
                </div>
                <div className="ml-auto">
                  <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    ACTIVE
                  </span>
                </div>
              </div>
            </div>

            {/* Station Info / Edit Card */}
            {station && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between mb-2 gap-3">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-sm font-black text-white">Assigned Police Station</h3>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={openEditMode}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-bold transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit Profile
                      </button>
                    )}

                    <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/80 p-0.5 flex items-center justify-center shrink-0 shadow overflow-hidden">
                      <img
                        src={displayedLogo}
                        alt={station?.station_name || 'Station'}
                        className="w-full h-full object-contain drop-shadow"
                      />
                    </div>
                  </div>
                </div>

                {!isEditing ? (
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Station Name</p>
                      <p className="text-base font-black text-white mt-0.5">{station.station_name || station.name}</p>
                    </div>
                    {station.station_code && (
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Station Code</p>
                        <p className="text-sm font-mono font-bold text-indigo-400 mt-0.5">{station.station_code}</p>
                      </div>
                    )}
                    {station.address && (
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Address</p>
                        <p className="text-sm text-slate-300 mt-0.5 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                          {station.address}
                        </p>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Email / Username</p>
                        <p className="text-sm font-mono text-slate-300 mt-0.5 flex items-center gap-1.5 truncate">
                          <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          {profile?.user?.email || user?.email || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Password</p>
                        <p className="text-sm font-mono text-slate-400 mt-0.5 flex items-center gap-1.5 tracking-widest">
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ••••••••••••
                        </p>
                      </div>
                    </div>
                    {station.contact_number && (
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Contact Number</p>
                        <p className="text-sm text-slate-300 mt-0.5 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-500" />
                          {station.contact_number}
                        </p>
                      </div>
                    )}
                    {station.latitude !== undefined && station.longitude !== undefined && (
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Station Coordinates</p>
                        <p className="text-sm font-mono text-slate-300 mt-0.5">
                          {station.latitude}, {station.longitude}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="space-y-4 pt-2 border-t border-slate-800">
                    {/* Logo Upload Picker */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                      <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-700 p-1 flex items-center justify-center overflow-hidden shrink-0">
                        <img
                          src={displayedLogo}
                          alt="Station Logo Preview"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <p className="text-xs font-bold text-white">Station Seal / Logo</p>
                        <p className="text-[11px] text-slate-400">
                          Upload PNG, JPG, WEBP, or GIF (max 5 MB). Reflected on dashboards and GIS maps.
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleLogoFileChange}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5 text-indigo-400" />
                            Change Logo
                          </button>
                          {form.logo_data && (
                            <button
                              type="button"
                              onClick={() => setForm((f) => ({ ...f, logo_data: '' }))}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-[11px] font-semibold text-slate-400 hover:text-white"
                            >
                              <X className="w-3 h-3" />
                              Discard New Image
                            </button>
                          )}
                        </div>
                        {fieldErrors.logo_data && (
                          <p className="text-red-400 text-[11px] font-medium">{fieldErrors.logo_data}</p>
                        )}
                      </div>
                    </div>

                    {/* Station Name & Code */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                          Station Name *
                        </label>
                        <input
                          type="text"
                          value={form.station_name}
                          onChange={(e) => setForm((f) => ({ ...f, station_name: e.target.value }))}
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                        />
                        {fieldErrors.station_name && (
                          <p className="text-red-400 text-[11px] mt-1">{fieldErrors.station_name}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                          Station Code *
                        </label>
                        <input
                          type="text"
                          value={form.station_code}
                          onChange={(e) => setForm((f) => ({ ...f, station_code: e.target.value.toUpperCase() }))}
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white uppercase focus:outline-none focus:border-indigo-500"
                        />
                        {fieldErrors.station_code && (
                          <p className="text-red-400 text-[11px] mt-1">{fieldErrors.station_code}</p>
                        )}
                      </div>
                    </div>

                    {/* Contact Number & Address */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                        Contact Number *
                      </label>
                      <input
                        type="text"
                        value={form.contact_number}
                        onChange={(e) => setForm((f) => ({ ...f, contact_number: e.target.value }))}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
                      />
                      {fieldErrors.contact_number && (
                        <p className="text-red-400 text-[11px] mt-1">{fieldErrors.contact_number}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                        Address *
                      </label>
                      <textarea
                        rows={2}
                        value={form.address}
                        onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
                      />
                      {fieldErrors.address && (
                        <p className="text-red-400 text-[11px] mt-1">{fieldErrors.address}</p>
                      )}
                    </div>

                    {/* Station Account Email/Username & Password (below Address) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                          Email / Username *
                        </label>
                        <input
                          type="text"
                          value={form.email}
                          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                          placeholder="station@emergencylink.ph"
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
                        />
                        {fieldErrors.email && (
                          <p className="text-red-400 text-[11px] mt-1">{fieldErrors.email}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                          Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={form.password}
                            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                            placeholder="Leave blank to keep current"
                            autoComplete="new-password"
                            className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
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
                        {fieldErrors.password && (
                          <p className="text-red-400 text-[11px] mt-1">{fieldErrors.password}</p>
                        )}
                      </div>
                    </div>

                    {/* Station Coordinates + Interactive Map Pin */}
                    <div className="p-3.5 bg-slate-800/50 border border-slate-700/60 rounded-xl space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Latitude *
                          </label>
                          <input
                            type="text"
                            value={form.latitude}
                            onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                          />
                          {fieldErrors.latitude && (
                            <p className="text-red-400 text-[10px] mt-1">{fieldErrors.latitude}</p>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Longitude *
                          </label>
                          <input
                            type="text"
                            value={form.longitude}
                            onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                          />
                          {fieldErrors.longitude && (
                            <p className="text-red-400 text-[10px] mt-1">{fieldErrors.longitude}</p>
                          )}
                        </div>
                      </div>

                      <LocationPickerMap
                        latitude={parseFloat(form.latitude) || 8.9475}
                        longitude={parseFloat(form.longitude) || 125.5406}
                        onChange={(lat, lng) =>
                          setForm((f) => ({ ...f, latitude: String(lat), longitude: String(lng) }))
                        }
                        heightClass="h-52"
                      />
                    </div>

                    <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditing(false);
                          setFieldErrors({});
                        }}
                        disabled={saving}
                        className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition-colors shadow-lg shadow-indigo-600/25 disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {saving ? 'Saving Changes...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Access Notice */}
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4">
              <p className="text-xs font-bold text-amber-400 mb-1">Access Scope</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Your account has access to incidents, patrols, and GIS data belonging to{' '}
                <span className="text-white font-bold">{station?.station_name || station?.name || 'your station'}</span> only.
                For cross-station access, contact the Admin Command Center.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
