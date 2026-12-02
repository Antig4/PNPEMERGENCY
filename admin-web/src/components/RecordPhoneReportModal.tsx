import React, { useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Car,
  Flame,
  MapPin,
  Phone,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { EmergencyType, Incident, PatrolOfficer, StationInfo } from '../types';
import { BUTUAN_BARANGAYS } from '../utils/barangay';
import { stationService } from '../services/stationService';

interface RecordPhoneReportModalProps {
  isOpen: boolean;
  station?: StationInfo | null;
  onClose: () => void;
  onCreated: (incident: Incident) => void;
}

const getCurrentLocalDateTimeInput = (): string => {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
};

export const RecordPhoneReportModal: React.FC<RecordPhoneReportModalProps> = ({
  isOpen,
  station,
  onClose,
  onCreated,
}) => {
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [emergencyType, setEmergencyType] = useState<EmergencyType>('CRIME_POLICE');
  const [selectedBarangay, setSelectedBarangay] = useState<string>('');
  const [latitude, setLatitude] = useState<string>('8.947500');
  const [longitude, setLongitude] = useState<string>('125.540600');
  const [landmark, setLandmark] = useState('');
  const [description, setDescription] = useState('');
  const [receivedAt, setReceivedAt] = useState<string>(() => getCurrentLocalDateTimeInput());
  const [patrolId, setPatrolId] = useState<string>('');
  const [patrols, setPatrols] = useState<PatrolOfficer[]>([]);
  const [loadingPatrols, setLoadingPatrols] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Auto-initialize logged-in station coordinates, current timestamp, and station patrols on open
  useEffect(() => {
    if (!isOpen) return;

    setCallerName('');
    setCallerPhone('');
    setEmergencyType('CRIME_POLICE');
    setSelectedBarangay('');
    setLandmark('');
    setDescription('');
    setPatrolId('');
    setError('');
    setReceivedAt(getCurrentLocalDateTimeInput());

    if (station?.latitude && station?.longitude) {
      setLatitude(Number(station.latitude).toFixed(6));
      setLongitude(Number(station.longitude).toFixed(6));
    } else {
      setLatitude('8.947500');
      setLongitude('125.540600');
    }

    setLoadingPatrols(true);
    stationService
      .getPatrols()
      .then((list) => setPatrols(list))
      .catch(() => setPatrols([]))
      .finally(() => setLoadingPatrols(false));
  }, [isOpen, station?.latitude, station?.longitude]);

  if (!isOpen) return null;

  const handleBarangayChange = (name: string) => {
    setSelectedBarangay(name);
    const match = BUTUAN_BARANGAYS.find((b) => b.name === name);
    if (match) {
      setLatitude(match.lat.toFixed(6));
      setLongitude(match.lng.toFixed(6));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedBarangay.trim()) {
      setError('Please select the incident Barangay.');
      return;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setError('Valid incident Latitude and Longitude coordinates are required.');
      return;
    }

    if (!description.trim()) {
      setError('Please enter the incident description reported by the caller.');
      return;
    }

    setSubmitting(true);
    try {
      const isoTimestamp = receivedAt ? new Date(receivedAt).toISOString() : undefined;
      const created = await stationService.createPhoneReport({
        caller_name: callerName.trim() || undefined,
        caller_phone: callerPhone.trim() || undefined,
        emergency_type: emergencyType,
        barangay: selectedBarangay.trim(),
        landmark: landmark.trim() || undefined,
        latitude: lat,
        longitude: lng,
        description: description.trim(),
        reported_at: isoTimestamp,
        ...(patrolId ? { patrol_id: Number(patrolId) } : {}),
      });
      onCreated(created);
      onClose();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        Object.values(err?.response?.data?.errors || {})?.flat()?.[0] ||
        err?.message ||
        'Failed to record phone call report.';
      setError(String(msg));
    } finally {
      setSubmitting(false);
    }
  };

  const stationLabel = station?.station_code
    ? `${station.station_code} — ${station.station_name || station.name || ''}`
    : station?.station_name || station?.name || 'Assigned Station Desk';

  const emergencyOptions: { value: EmergencyType; label: string; icon: any; activeCls: string }[] = [
    {
      value: 'CRIME_POLICE',
      label: 'Crime / Police',
      icon: ShieldAlert,
      activeCls: 'bg-red-600/20 border-red-500 text-red-300',
    },
    {
      value: 'MEDICAL',
      label: 'Medical Emergency',
      icon: ShieldCheck,
      activeCls: 'bg-blue-600/20 border-blue-500 text-blue-300',
    },
    {
      value: 'FIRE_RESCUE',
      label: 'Fire Emergency',
      icon: Flame,
      activeCls: 'bg-amber-600/20 border-amber-500 text-amber-300',
    },
  ];

  return (
    <div className="fixed inset-0 z-[10000] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
              <PhoneCall className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                Record SIM Phone Call Report
              </h3>
              <p className="text-[11px] text-slate-400">
                Log an incident reported directly via cellular SIM phone call (Call Method: Phone Call)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="bg-rose-500/10 border border-rose-500/35 text-rose-300 px-4 py-3 rounded-xl text-xs font-bold">
              {error}
            </div>
          )}

          {/* Auto-set Station & Timestamp Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                Receiving Police Station
              </label>
              <div className="px-3.5 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs font-black text-indigo-200 truncate">
                {stationLabel}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-emerald-400" />
                Date &amp; Time Call Received
              </label>
              <input
                type="datetime-local"
                value={receivedAt}
                onChange={(e) => setReceivedAt(e.target.value)}
                required
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-500 focus:outline-none text-xs text-white font-mono"
              />
            </div>
          </div>

          {/* Caller Info (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-500" />
                Caller Name <span className="text-slate-500 font-semibold">(Optional)</span>
              </label>
              <input
                type="text"
                value={callerName}
                onChange={(e) => setCallerName(e.target.value)}
                placeholder="e.g. Juan dela Cruz"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-500" />
                Caller Phone Number <span className="text-slate-500 font-semibold">(Optional)</span>
              </label>
              <input
                type="text"
                value={callerPhone}
                onChange={(e) => setCallerPhone(e.target.value)}
                placeholder="e.g. 0917 123 4567"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white font-mono placeholder-slate-500"
              />
            </div>
          </div>

          {/* Emergency Type Selector */}
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              Emergency Type *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {emergencyOptions.map((opt) => {
                const Icon = opt.icon;
                const isSelected = emergencyType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEmergencyType(opt.value)}
                    className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-black transition-all ${
                      isSelected
                        ? opt.activeCls
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Barangay & Coordinates */}
          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-red-400" />
                Barangay &amp; Incident Location *
              </label>
              <select
                value={selectedBarangay}
                onChange={(e) => handleBarangayChange(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white font-semibold"
              >
                <option value="">Select Barangay in Butuan City...</option>
                {BUTUAN_BARANGAYS.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-slate-200 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Landmark / Additional Location Details
              </label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g. Near Brgy. Hall, highway crossing, street corner..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white placeholder-slate-500"
              />
            </div>
          </div>

          {/* Incident Description */}
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
              Incident Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize details provided by the phone caller (situation, persons involved, urgency)..."
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
            />
          </div>

          {/* Assigned Patrol Officer (Optional Dispatch) */}
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
              <Car className="w-3.5 h-3.5 text-blue-400" />
              Assigned Patrol Officer <span className="text-slate-500 font-semibold">(Optional)</span>
            </label>
            <select
              value={patrolId}
              onChange={(e) => setPatrolId(e.target.value)}
              disabled={loadingPatrols}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-xs text-white font-semibold disabled:opacity-60"
            >
              <option value="">Unassigned (Keep at Station Desk for later dispatch)</option>
              {patrols.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.unitName || p.officerName} ({p.badgeNumber}) — {p.availabilityStatus}
                </option>
              ))}
            </select>
          </div>

          {/* Submit Footer */}
          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-bold transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-lg shadow-emerald-600/25 transition-all disabled:opacity-50"
            >
              <PhoneCall className="w-4 h-4" />
              <span>{submitting ? 'Recording...' : 'Submit Phone Report'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
