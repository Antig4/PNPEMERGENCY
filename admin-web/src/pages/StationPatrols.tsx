import React, { useState, useEffect, useCallback } from 'react';
import { Header } from '../components/Header';
import {
  stationPatrolUnitService,
  PatrolOfficerDetail,
  CreateOfficerPayload,
  UpdateOfficerPayload,
  AssignUnitPayload,
  ReassignPayload,
} from '../services/patrolUnitService';
import {
  Car, Plus, Search, RefreshCw, Shield, MapPin, Edit3, UserPlus,
  ArrowRightLeft, X, Eye, EyeOff, CheckCircle, AlertCircle
} from 'lucide-react';

// ─── Status Config ─────────────────────────────────────────────────────────────
const STATUS_CFG: Record<string, { label: string; dot: string; badge: string }> = {
  AVAILABLE:  { label: 'Available',  dot: 'bg-emerald-500', badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' },
  RESPONDING: { label: 'Responding', dot: 'bg-indigo-500',  badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30' },
  ON_SCENE:   { label: 'On Scene',   dot: 'bg-violet-500',  badge: 'bg-violet-500/10 text-violet-400 border-violet-500/30' },
  OFF_DUTY:   { label: 'Off Duty',   dot: 'bg-slate-500',   badge: 'bg-slate-500/10 text-slate-400 border-slate-500/30' },
  OFFLINE:    { label: 'Offline',    dot: 'bg-red-500',     badge: 'bg-red-500/10 text-red-400 border-red-500/30' },
};

interface Toast {
  type: 'success' | 'error';
  message: string;
}

// ─── Modal 1: Add Patrol Unit (Station Scoped) ─────────────────────────────────
interface AddUnitModalProps {
  officers: PatrolOfficerDetail[];
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const AddUnitModal: React.FC<AddUnitModalProps> = ({ officers, onClose, onSuccess }) => {
  const [unitName, setUnitName] = useState('');
  const [status, setStatus] = useState('AVAILABLE');
  const [assignMode, setAssignMode] = useState<'existing' | 'new'>('existing');
  const [selectedOfficerId, setSelectedOfficerId] = useState('');

  // New officer fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [badgeNumber, setBadgeNumber] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!unitName.trim()) {
      setError('Patrol unit name is required.');
      return;
    }

    setSaving(true);
    try {
      if (assignMode === 'existing') {
        if (!selectedOfficerId) {
          setError('Please select an officer to assign to this unit.');
          setSaving(false);
          return;
        }
        await stationPatrolUnitService.assignUnit(selectedOfficerId, {
          patrol_unit_name: unitName.trim(),
          availability_status: status,
        });
        onSuccess(`Patrol unit "${unitName}" created and assigned to officer successfully.`);
        onClose();
      } else {
        if (!fullName.trim() || !badgeNumber.trim() || !email.trim() || !password) {
          setError('Please fill in all required officer credentials.');
          setSaving(false);
          return;
        }
        if (password.length < 8) {
          setError('Password must be at least 8 characters.');
          setSaving(false);
          return;
        }
        await stationPatrolUnitService.createOfficer({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          mobile_number: mobileNumber.trim(),
          password,
          badge_number: badgeNumber.trim().toUpperCase(),
          patrol_unit_name: unitName.trim(),
          availability_status: status,
        });
        onSuccess(`Patrol unit "${unitName}" registered with officer ${fullName.trim()}.`);
        onClose();
      }
    } catch (err: any) {
      const errData = err?.response?.data;
      const msg = errData?.message || (errData?.errors ? Object.values(errData.errors).flat().join(' ') : err?.message || 'Failed to create patrol unit.');
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
          <div className="flex items-center gap-2">
            <Car className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-black text-white">Add Station Patrol Unit</h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-red-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Patrol Unit Name / Call Sign *
              </label>
              <input
                type="text"
                value={unitName}
                onChange={e => setUnitName(e.target.value)}
                placeholder="e.g. Unit 4, Alpha Patrol"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Initial Status
              </label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {Object.entries(STATUS_CFG).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              Officer Assignment
            </label>
            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                onClick={() => setAssignMode('existing')}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  assignMode === 'existing'
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                Assign Existing Officer
              </button>
              <button
                type="button"
                onClick={() => setAssignMode('new')}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  assignMode === 'new'
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                Register New Officer
              </button>
            </div>

            {assignMode === 'existing' ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Select Officer from Station *
                </label>
                <select
                  value={selectedOfficerId}
                  onChange={e => setSelectedOfficerId(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  required
                >
                  <option value="">-- Choose an Officer --</option>
                  {officers.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.officerName} ({o.badgeNumber}) — Unit: {o.unitName || 'Unassigned'}
                    </option>
                  ))}
                </select>
                {officers.length === 0 && (
                  <p className="text-xs text-amber-400 mt-1.5">No officers currently registered under your station.</p>
                )}
              </div>
            ) : (
              <div className="space-y-3 bg-slate-800/50 p-3.5 rounded-xl border border-slate-800">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Full Name *</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="PO1 Juan Dela Cruz"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Badge Number *</label>
                    <input
                      type="text"
                      value={badgeNumber}
                      onChange={e => setBadgeNumber(e.target.value)}
                      placeholder="BCPO-00123"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Email *</label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="officer@station.pnp.gov.ph"
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Password *</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 pr-8 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(s => !s)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Mobile Number</label>
                  <input
                    type="text"
                    value={mobileNumber}
                    onChange={e => setMobileNumber(e.target.value)}
                    placeholder="0918XXXXXXX"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-bold text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black rounded-xl transition-colors disabled:opacity-50"
            >
              {saving ? 'Creating Unit...' : 'Add Patrol Unit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Modal 2: Add / Edit Patrol Officer ────────────────────────────────────────
interface OfficerFormProps {
  editing?: PatrolOfficerDetail | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const OfficerFormModal: React.FC<OfficerFormProps> = ({ editing, onClose, onSuccess }) => {
  const [form, setForm] = useState({
    full_name: editing?.officerName ?? '',
    email: editing?.email ?? '',
    mobile_number: editing?.mobileNumber ?? '',
    password: '',
    badge_number: editing?.badgeNumber ?? '',
    patrol_unit_name: editing?.unitName ?? '',
    availability_status: editing?.availabilityStatus ?? 'AVAILABLE',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.full_name.trim()) e.full_name = 'Full name is required';
    if (!editing && !form.email.trim()) e.email = 'Email is required';
    if (!editing && (!form.password || form.password.length < 8)) e.password = 'Password must be at least 8 characters';
    if (editing && form.password && form.password.length < 8) e.password = 'New password must be at least 8 characters';
    if (!form.badge_number.trim()) e.badge_number = 'Badge number is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      if (editing) {
        const payload: Omit<UpdateOfficerPayload, 'police_station_id'> = {
          full_name: form.full_name.trim(),
          email: form.email.trim() ? form.email.trim().toLowerCase() : undefined,
          password: form.password ? form.password : undefined,
          mobile_number: form.mobile_number.trim(),
          badge_number: form.badge_number.trim().toUpperCase(),
          patrol_unit_name: form.patrol_unit_name.trim(),
          availability_status: form.availability_status,
        };
        await stationPatrolUnitService.updateOfficer(editing.id, payload);
        onSuccess(`Patrol officer ${form.full_name.trim()} updated successfully.`);
      } else {
        const payload: Omit<CreateOfficerPayload, 'police_station_id'> = {
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          mobile_number: form.mobile_number.trim(),
          password: form.password,
          badge_number: form.badge_number.trim().toUpperCase(),
          patrol_unit_name: form.patrol_unit_name.trim(),
          availability_status: form.availability_status,
        };
        await stationPatrolUnitService.createOfficer(payload);
        onSuccess(`Patrol officer ${form.full_name.trim()} registered successfully.`);
      }
      onClose();
    } catch (err: any) {
      const errData = err?.response?.data;
      const msg = errData?.message || (errData?.errors ? Object.values(errData.errors).flat().join(' ') : err?.message || 'Operation failed.');
      setErrors({ _form: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-black text-white">{editing ? 'Edit Patrol Officer' : 'Register Patrol Officer'}</h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {errors._form && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-red-400 text-xs">
              {errors._form}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Full Name *</label>
              <input
                type="text"
                value={form.full_name}
                onChange={e => set('full_name', e.target.value)}
                placeholder="Officer full name"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              {errors.full_name && <p className="text-red-400 text-[11px] mt-1">{errors.full_name}</p>}
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Badge Number *</label>
              <input
                type="text"
                value={form.badge_number}
                onChange={e => set('badge_number', e.target.value)}
                placeholder="PNP-XXXX-000"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
              />
              {errors.badge_number && <p className="text-red-400 text-[11px] mt-1">{errors.badge_number}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Mobile Number</label>
              <input
                type="text"
                value={form.mobile_number}
                onChange={e => set('mobile_number', e.target.value)}
                placeholder="0918XXXXXXX"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Patrol Unit Name</label>
              <input
                type="text"
                value={form.patrol_unit_name}
                onChange={e => set('patrol_unit_name', e.target.value)}
                placeholder="e.g. Unit 3 (optional)"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                {editing ? 'Email' : 'Email *'}
              </label>
              <input
                type="email"
                value={form.email}
                onChange={e => set('email', e.target.value)}
                placeholder="officer@station.pnp.gov.ph"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              {errors.email && <p className="text-red-400 text-[11px] mt-1">{errors.email}</p>}
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                {editing ? 'New Password (optional)' : 'Password *'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={e => set('password', e.target.value)}
                  placeholder={editing ? 'Leave blank to keep current' : 'Min 8 characters'}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 pr-9 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(s => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-red-400 text-[11px] mt-1">{errors.password}</p>}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Duty Status</label>
            <select
              value={form.availability_status}
              onChange={e => set('availability_status', e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              {Object.entries(STATUS_CFG).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>

          <div className="pt-4 border-t border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-bold text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black rounded-xl transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Update Officer' : 'Register Officer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Modal 3: Assign / Reassign Officer ────────────────────────────────────────
interface AssignModalProps {
  officer?: PatrolOfficerDetail | null;
  officers: PatrolOfficerDetail[];
  isReassign?: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const AssignUnitModal: React.FC<AssignModalProps> = ({ officer, officers, isReassign, onClose, onSuccess }) => {
  const [selectedOfficerId, setSelectedOfficerId] = useState(officer?.id || (officers[0]?.id || ''));
  const [unitName, setUnitName] = useState(officer?.unitName ?? '');
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState(officer?.availabilityStatus || 'AVAILABLE');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const targetOfficer = officer || officers.find(o => o.id === selectedOfficerId);

  useEffect(() => {
    if (!officer && targetOfficer) {
      setUnitName(targetOfficer.unitName || '');
      setStatus(targetOfficer.availabilityStatus);
    }
  }, [selectedOfficerId, officer, targetOfficer]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOfficerId) {
      setError('Please select an officer.');
      return;
    }
    if (!unitName.trim()) {
      setError('Patrol unit name is required.');
      return;
    }

    setSaving(true);
    try {
      if (isReassign) {
        await stationPatrolUnitService.reassign(selectedOfficerId, {
          patrol_unit_name: unitName.trim(),
          reason: reason.trim() || undefined,
        });
        onSuccess(`Officer reassigned to "${unitName.trim()}" successfully.`);
      } else {
        await stationPatrolUnitService.assignUnit(selectedOfficerId, {
          patrol_unit_name: unitName.trim(),
          availability_status: status,
        });
        onSuccess(`Officer assigned to unit "${unitName.trim()}".`);
      }
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Operation failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
          <div className="flex items-center gap-2">
            {isReassign ? (
              <ArrowRightLeft className="w-5 h-5 text-amber-400" />
            ) : (
              <Shield className="w-5 h-5 text-indigo-400" />
            )}
            <h2 className="text-base font-black text-white">
              {isReassign ? 'Reassign Officer' : 'Assign Officer to Patrol Unit'}
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-red-400 text-xs">
              {error}
            </div>
          )}

          {officer ? (
            <div className="bg-slate-800/80 rounded-xl px-4 py-3 flex items-center gap-3 border border-slate-700/50">
              <Shield className="w-5 h-5 text-indigo-400 shrink-0" />
              <div>
                <p className="text-sm font-black text-white">{officer.officerName}</p>
                <p className="text-[11px] text-slate-400 font-mono">
                  Badge: {officer.badgeNumber} · Current: {officer.unitName || 'Unassigned'}
                </p>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Select Officer *
              </label>
              <select
                value={selectedOfficerId}
                onChange={e => setSelectedOfficerId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {officers.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.officerName} ({o.badgeNumber}) — Unit: {o.unitName || 'None'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Patrol Unit Name / Identifier *
            </label>
            <input
              type="text"
              value={unitName}
              onChange={e => setUnitName(e.target.value)}
              placeholder="e.g. Unit 2"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              required
            />
          </div>

          {!isReassign ? (
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Status after Assignment
              </label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {Object.entries(STATUS_CFG).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Reassignment Reason (Optional)
              </label>
              <textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                rows={2}
                placeholder="Reason for reassignment..."
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
          )}

          <div className="pt-4 border-t border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-bold text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black rounded-xl transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : isReassign ? 'Confirm Reassignment' : 'Assign Unit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Modal 4: Officer & Unit Details ──────────────────────────────────────────
const OfficerDetailModal: React.FC<{ officer: PatrolOfficerDetail; onClose: () => void }> = ({ officer, onClose }) => {
  const cfg = STATUS_CFG[officer.availabilityStatus] || STATUS_CFG.OFFLINE;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
          <div className="flex items-center gap-2">
            <Eye className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-black text-white">Patrol Officer Details</h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
              <Shield className="w-7 h-7 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">{officer.officerName}</h3>
              <p className="text-xs font-mono text-slate-400">Badge No: {officer.badgeNumber}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Patrol Unit', value: officer.unitName || 'Unassigned' },
              { label: 'Station',     value: officer.stationName || 'Assigned Station' },
              { label: 'Mobile No.',  value: officer.mobileNumber || '—' },
              { label: 'Email',       value: officer.email || '—' },
            ].map(({ label, value }) => (
              <div key={label} className="bg-slate-800/60 rounded-xl px-3.5 py-2.5 border border-slate-700/40">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">{label}</p>
                <p className="text-xs font-semibold text-white truncate">{value}</p>
              </div>
            ))}
          </div>

          <div className="bg-slate-800/60 rounded-xl px-4 py-3 flex items-center justify-between border border-slate-700/40">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Duty Status</span>
            <span className={`flex items-center gap-1.5 text-xs font-black px-2.5 py-1 rounded-full border ${cfg.badge}`}>
              <span className={`w-2 h-2 rounded-full ${cfg.dot} ${officer.availabilityStatus === 'AVAILABLE' ? 'animate-pulse' : ''}`} />
              {cfg.label}
            </span>
          </div>

          {officer.currentLatitude && officer.currentLongitude ? (
            <div className="bg-slate-800/60 rounded-xl px-4 py-3 border border-slate-700/40 space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <MapPin className="w-4 h-4 text-red-400 shrink-0" />
                <span>Live GPS Location</span>
              </div>
              <p className="text-xs font-mono text-indigo-400 pl-6">
                {officer.currentLatitude.toFixed(5)}, {officer.currentLongitude.toFixed(5)}
              </p>
              {officer.locationUpdatedAt && (
                <p className="text-[10px] text-slate-500 pl-6">
                  Updated: {new Date(officer.locationUpdatedAt).toLocaleTimeString()}
                </p>
              )}
            </div>
          ) : (
            <div className="bg-slate-800/40 rounded-xl px-4 py-2.5 border border-slate-800 text-slate-500 text-xs italic">
              GPS location coordinates unavailable.
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 bg-slate-800/30 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Main Station Patrols Page ─────────────────────────────────────────────────
type ModalType = 'addUnit' | 'addOfficer' | 'edit' | 'assign' | 'reassign' | 'detail' | null;

export const StationPatrols: React.FC = () => {
  const [officers, setOfficers] = useState<PatrolOfficerDetail[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [modal, setModal] = useState<ModalType>(null);
  const [selected, setSelected] = useState<PatrolOfficerDetail | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  const showToast = (type: Toast['type'], message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchOfficers = useCallback(async (quiet = false) => {
    if (!quiet) setIsLoading(true);
    setIsRefreshing(true);
    try {
      const data = await stationPatrolUnitService.getOfficers();
      setOfficers(data);
      setLastUpdated(new Date());
    } catch {
      showToast('error', 'Failed to fetch station patrol officers.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOfficers();
    const interval = setInterval(() => fetchOfficers(true), 12000);
    return () => clearInterval(interval);
  }, [fetchOfficers]);

  const onSuccess = (msg: string) => {
    showToast('success', msg);
    fetchOfficers(true);
  };

  const filtered = officers.filter(o => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      o.officerName.toLowerCase().includes(q) ||
      o.badgeNumber.toLowerCase().includes(q) ||
      (o.unitName || '').toLowerCase().includes(q);
    const matchStatus = !filterStatus || o.availabilityStatus === filterStatus;
    return matchSearch && matchStatus;
  });

  const available  = officers.filter(o => o.availabilityStatus === 'AVAILABLE').length;
  const responding = officers.filter(o => o.availabilityStatus === 'RESPONDING').length;
  const onScene    = officers.filter(o => o.availabilityStatus === 'ON_SCENE').length;

  const openModal = (type: ModalType, officer?: PatrolOfficerDetail) => {
    setSelected(officer || null);
    setModal(type);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-950">
      {/* Toast */}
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

      {/* Header */}
      <Header
        title="Station Patrol Units"
        subtitle="Manage Station Patrol Units, Officer Assignments & Live Duty Status"
        onRefresh={() => fetchOfficers(true)}
        isRefreshing={isRefreshing}
        lastUpdated={lastUpdated}
      />

      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {/* Statistics Cards */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Total Patrol Units', value: officers.length, color: 'text-slate-200', bg: 'bg-slate-900 border-slate-800' },
            { label: 'Available Units',   value: available,       color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20' },
            { label: 'Responding',        value: responding,      color: 'text-indigo-400',  bg: 'bg-indigo-500/10 border-indigo-500/20' },
            { label: 'On Scene',          value: onScene,         color: 'text-violet-400',  bg: 'bg-violet-500/10 border-violet-500/20' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} border rounded-2xl p-4 text-center shadow-lg`}>
              <p className={`text-2xl font-black ${s.color}`}>{s.value}</p>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Toolbar with Management Buttons */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-2.5 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search unit name, officer, badge number..."
                className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">All Statuses</option>
              {Object.entries(STATUS_CFG).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openModal('addUnit')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black rounded-xl transition-colors shadow-lg shadow-indigo-600/20"
            >
              <Car className="w-3.5 h-3.5" />
              <span>Add Patrol Unit</span>
            </button>

            <button
              onClick={() => openModal('addOfficer')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-black rounded-xl transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 text-indigo-400" />
              <span>Add Patrol Officer</span>
            </button>

            <button
              onClick={() => openModal('assign')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-black rounded-xl transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              <span>Assign Officer to Unit</span>
            </button>
          </div>
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20 bg-slate-900 border border-slate-800 rounded-2xl">
            <RefreshCw className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 bg-slate-900 border border-slate-800 rounded-2xl">
            <Car className="w-12 h-12 mx-auto mb-3 text-slate-700" />
            <p className="text-sm font-semibold text-slate-500">
              {officers.length === 0
                ? 'No patrol units or officers registered for your station.'
                : 'No patrol records match the search filter.'}
            </p>
            <div className="flex justify-center gap-3 mt-4">
              <button
                onClick={() => openModal('addUnit')}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl"
              >
                Create Patrol Unit
              </button>
              <button
                onClick={() => openModal('addOfficer')}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl border border-slate-700"
              >
                Register Officer
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-indigo-400" />
                <h3 className="text-xs font-black text-white uppercase tracking-wider">Station Patrol Units</h3>
              </div>
              <span className="text-[11px] font-bold text-slate-500">{filtered.length} of {officers.length} active</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-800/60 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-extrabold text-[10px]">
                    <th className="py-3.5 px-4">Patrol Unit</th>
                    <th className="py-3.5 px-4">Assigned Officer</th>
                    <th className="py-3.5 px-4">Badge Number</th>
                    <th className="py-3.5 px-4">Duty Status</th>
                    <th className="py-3.5 px-4 hidden lg:table-cell">GPS Location</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-200 font-medium">
                  {filtered.map(officer => {
                    const cfg = STATUS_CFG[officer.availabilityStatus] || STATUS_CFG.OFFLINE;
                    return (
                      <tr key={officer.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 font-black text-white">
                          <div className="flex items-center gap-2">
                            <Car className="w-4 h-4 text-indigo-400 shrink-0" />
                            <span>{officer.unitName || <span className="text-slate-500 font-normal italic">Unassigned Unit</span>}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-100">{officer.officerName}</td>
                        <td className="py-3.5 px-4 font-mono text-slate-300">{officer.badgeNumber}</td>
                        <td className="py-3.5 px-4">
                          <span className={`flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full border w-fit ${cfg.badge}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${officer.availabilityStatus === 'AVAILABLE' ? 'animate-pulse' : ''}`} />
                            {cfg.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 hidden lg:table-cell font-mono text-indigo-400">
                          {officer.currentLatitude && officer.currentLongitude ? (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-red-400" />
                              {officer.currentLatitude.toFixed(4)}, {officer.currentLongitude.toFixed(4)}
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openModal('detail', officer)}
                              title="View Details"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openModal('edit', officer)}
                              title="Edit Unit / Officer"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-slate-800 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openModal('assign', officer)}
                              title="Assign Officer to Unit"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition-colors"
                            >
                              <Shield className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openModal('reassign', officer)}
                              title="Reassign Officer"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {modal === 'addUnit' && (
        <AddUnitModal
          officers={officers}
          onClose={() => setModal(null)}
          onSuccess={onSuccess}
        />
      )}

      {modal === 'addOfficer' && (
        <OfficerFormModal
          editing={null}
          onClose={() => setModal(null)}
          onSuccess={onSuccess}
        />
      )}

      {modal === 'edit' && selected && (
        <OfficerFormModal
          editing={selected}
          onClose={() => setModal(null)}
          onSuccess={onSuccess}
        />
      )}

      {(modal === 'assign' || modal === 'reassign') && (
        <AssignUnitModal
          officer={selected}
          officers={officers}
          isReassign={modal === 'reassign'}
          onClose={() => setModal(null)}
          onSuccess={onSuccess}
        />
      )}

      {modal === 'detail' && selected && (
        <OfficerDetailModal officer={selected} onClose={() => setModal(null)} />
      )}
    </div>
  );
};
