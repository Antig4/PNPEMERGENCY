import React, { useState, useEffect } from 'react';
import { Header } from '../components/Header';
import { stationService, CreateStationPayload } from '../services/stationService';
import { PoliceStation } from '../types';
import { getStationLogo } from '../utils/stationLogo';
import { LocationPickerMap } from '../components/LocationPickerMap';
import {
  Building2, Phone, MapPin, Plus, X, Search,
  CheckCircle, AlertCircle, RefreshCw, Compass, Mail, Lock, Eye, EyeOff
} from 'lucide-react';

interface Toast {
  type: 'success' | 'error';
  message: string;
}

// ─── Add Police Station Modal ──────────────────────────────────────────────────
interface AddStationModalProps {
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const AddStationModal: React.FC<AddStationModalProps> = ({ onClose, onSuccess }) => {
  const [form, setForm] = useState({
    station_name: '',
    station_code: '',
    address: '',
    contact_number: '',
    email: '',
    password: '',
    latitude: '8.9475',
    longitude: '125.5406',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.station_name.trim()) e.station_name = 'Police station name is required';
    if (!form.station_code.trim()) {
      e.station_code = 'Station code is required';
    } else if (!/^[A-Za-z0-9-_]+$/.test(form.station_code.trim())) {
      e.station_code = 'Station code can only contain letters, numbers, and hyphens (e.g. BCPO-PS4)';
    }
    if (!form.address.trim()) e.address = 'Complete station address is required';
    if (!form.contact_number.trim()) e.contact_number = 'Contact number is required';
    if (!form.email.trim()) {
      e.email = 'Email / Username is required';
    } else if (/\s/.test(form.email.trim())) {
      e.email = 'Email / Username cannot contain spaces';
    }
    if (!form.password) {
      e.password = 'Password is required';
    } else if (form.password.length < 6) {
      e.password = 'Password must be at least 6 characters';
    }

    if (form.latitude && isNaN(Number(form.latitude))) {
      e.latitude = 'Latitude must be a valid number';
    }
    if (form.longitude && isNaN(Number(form.longitude))) {
      e.longitude = 'Longitude must be a valid number';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const payload: CreateStationPayload = {
        station_name: form.station_name.trim(),
        station_code: form.station_code.trim().toUpperCase(),
        address: form.address.trim(),
        contact_number: form.contact_number.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        latitude: form.latitude ? parseFloat(form.latitude) : 8.9475,
        longitude: form.longitude ? parseFloat(form.longitude) : 125.5406,
      };

      await stationService.createStation(payload);
      onSuccess(`Police Station "${payload.station_name}" (${payload.station_code}) registered successfully.`);
      onClose();
    } catch (err: any) {
      const respData = err?.response?.data;
      if (respData?.errors) {
        const flat: Record<string, string> = {};
        for (const [k, v] of Object.entries(respData.errors)) {
          flat[k] = Array.isArray(v) ? v[0] : String(v);
        }
        setErrors(flat);
      } else {
        const msg = respData?.message || err?.message || 'Failed to register police station.';
        setErrors({ _form: msg });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">Add Police Station</h2>
              <p className="text-[11px] text-slate-400">Register an operational desk into PNP EmergencyLink</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {errors._form && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-red-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errors._form}</span>
            </div>
          )}

          {/* Station Name */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Police Station Name *
            </label>
            <input
              type="text"
              value={form.station_name}
              onChange={e => set('station_name', e.target.value)}
              placeholder="e.g. Butuan City Police Station 4 (Doongan Desk)"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            {errors.station_name && (
              <p className="text-red-400 text-[11px] mt-1 font-medium">{errors.station_name}</p>
            )}
          </div>

          {/* Station Code & Contact Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Station Code / Identifier *
              </label>
              <input
                type="text"
                value={form.station_code}
                onChange={e => set('station_code', e.target.value.toUpperCase())}
                placeholder="e.g. BCPO-PS4"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 uppercase"
              />
              {errors.station_code && (
                <p className="text-red-400 text-[11px] mt-1 font-medium">{errors.station_code}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Contact Number *
              </label>
              <input
                type="text"
                value={form.contact_number}
                onChange={e => set('contact_number', e.target.value)}
                placeholder="e.g. 085-342-1234 / 0917-..."
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              {errors.contact_number && (
                <p className="text-red-400 text-[11px] mt-1 font-medium">{errors.contact_number}</p>
              )}
            </div>
          </div>

          {/* Station Address */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Complete Station Address *
            </label>
            <textarea
              rows={2}
              value={form.address}
              onChange={e => set('address', e.target.value)}
              placeholder="e.g. Montilla Blvd, Brgy. Doongan, Butuan City, Agusan del Norte"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
            />
            {errors.address && (
              <p className="text-red-400 text-[11px] mt-1 font-medium">{errors.address}</p>
            )}
          </div>

          {/* Desk Login Credentials (shown only during registration) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Email / Username *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={form.email}
                  onChange={e => set('email', e.target.value)}
                  placeholder="e.g. station7@emergencylink.ph"
                  autoComplete="off"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
              {errors.email && (
                <p className="text-red-400 text-[11px] mt-1 font-medium">{errors.email}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={e => set('password', e.target.value)}
                  placeholder="Min. 6 characters"
                  autoComplete="new-password"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-9 py-2.5 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-red-400 text-[11px] mt-1 font-medium">{errors.password}</p>
              )}
            </div>
          </div>

          {/* Interactive Map Pin & Geographic Coordinates Section */}
          <div className="pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowMapPicker(prev => !prev)}
              className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-bold transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{showMapPicker ? 'Hide Station Location Map' : 'Pin Station Location on Map'}</span>
            </button>

            {showMapPicker && (
              <div className="mt-3 p-3.5 bg-slate-800/60 border border-slate-700/50 rounded-xl space-y-3">
                <LocationPickerMap
                  latitude={parseFloat(form.latitude) || 8.9475}
                  longitude={parseFloat(form.longitude) || 125.5406}
                  onChange={(lat, lng) => {
                    setForm(f => ({
                      ...f,
                      latitude: String(lat),
                      longitude: String(lng),
                    }));
                  }}
                  heightClass="h-52"
                />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Latitude
                    </label>
                    <input
                      type="text"
                      value={form.latitude}
                      onChange={e => set('latitude', e.target.value)}
                      placeholder="8.9475"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                    />
                    {errors.latitude && <p className="text-red-400 text-[10px] mt-1">{errors.latitude}</p>}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Longitude
                    </label>
                    <input
                      type="text"
                      value={form.longitude}
                      onChange={e => set('longitude', e.target.value)}
                      placeholder="125.5406"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                    />
                    {errors.longitude && <p className="text-red-400 text-[10px] mt-1">{errors.longitude}</p>}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm font-bold text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-black rounded-xl transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50"
            >
              {saving ? 'Registering Station...' : 'Register Police Station'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Main Stations Component ───────────────────────────────────────────────────
export const Stations: React.FC = () => {
  const [stations, setStations] = useState<PoliceStation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const showToast = (type: Toast['type'], message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    loadStations();
  }, []);

  const loadStations = async () => {
    setIsLoading(true);
    try {
      const data = await stationService.getStations();
      setStations(data);
      setLastUpdated(new Date());
    } catch (e) {
      console.warn('Stations fetch error:', e);
      showToast('error', 'Failed to refresh police stations list.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuccess = (msg: string) => {
    showToast('success', msg);
    loadStations();
  };

  const filteredStations = stations.filter(station => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      station.stationName.toLowerCase().includes(q) ||
      station.stationCode.toLowerCase().includes(q) ||
      (station.address || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-950">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[100] flex items-center gap-3 px-4 py-3 rounded-xl border shadow-2xl text-sm font-semibold animate-in slide-in-from-top-2 ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-red-500/15 border-red-500/40 text-red-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header with Title, Live Monitored badge, Sync button, and Add Police Station action */}
      <Header
        title="Police Station Operational Desks"
        subtitle="Station Fleet Capacity, Active Duty Units & Sector Metrics"
        onRefresh={loadStations}
        isRefreshing={isLoading}
        lastUpdated={lastUpdated}
        action={
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-black rounded-lg transition-colors shadow-lg shadow-blue-600/25 shrink-0"
            title="Register New Police Station"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Police Station</span>
            <span className="sm:hidden">Add Station</span>
          </button>
        }
      />

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Content Area Sub-toolbar: Search & Station Metrics */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search station name, code (e.g. BCPO-PS1), address..."
              className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <span className="text-xs text-slate-400">
              <strong className="text-slate-200">{filteredStations.length}</strong> of{' '}
              <strong className="text-slate-200">{stations.length}</strong> Stations
            </span>

            {/* Mobile/Quick secondary Add Station button in content area */}
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/50 text-blue-400 hover:text-white text-xs font-bold rounded-xl transition-colors sm:hidden"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Station</span>
            </button>
          </div>
        </div>

        {/* Stations Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="w-6 h-6 text-blue-400 animate-spin" />
          </div>
        ) : filteredStations.length === 0 ? (
          <div className="text-center py-20 bg-slate-900/60 border border-slate-800/80 rounded-2xl">
            <Building2 className="w-12 h-12 mx-auto mb-3 text-slate-700" />
            <p className="text-sm font-semibold text-slate-400">
              {stations.length === 0
                ? 'No police stations registered in the system.'
                : 'No police stations match the search filter.'}
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition-colors shadow-lg shadow-blue-600/20"
            >
              <Plus className="w-4 h-4" />
              <span>Register New Police Station</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredStations.map((station) => (
              <div
                key={station.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col justify-between space-y-4 hover:border-blue-500/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-slate-700/80 p-1.5 flex items-center justify-center overflow-hidden shadow-inner shrink-0">
                      <img
                        src={getStationLogo(station.stationCode, station.stationName, station.logoUrl)}
                        alt={station.stationName}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          // Fallback icon if image fails
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                      {station.stationCode}
                    </span>
                  </div>

                  <h3 className="text-lg font-black text-white">{station.stationName}</h3>
                  <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{station.address || 'Address unlisted'}</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 font-mono">
                    <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{station.contactNumber || 'No contact number'}</span>
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-800 grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-800/60 rounded-xl p-2.5">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">TOTAL UNITS</p>
                    <p className="text-base font-black text-white">{station.totalPatrols}</p>
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-2.5">
                    <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">AVAILABLE</p>
                    <p className="text-base font-black text-emerald-400">{station.availablePatrols}</p>
                  </div>

                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5">
                    <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">ACTIVE</p>
                    <p className="text-base font-black text-amber-400">{station.activeIncidents}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Police Station Modal */}
      {isAddModalOpen && (
        <AddStationModal
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  );
};
