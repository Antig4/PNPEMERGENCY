import React, { useState, useEffect, useCallback } from 'react';
import { Header } from '../components/Header';
import {
  adminPatrolUnitService,
  PatrolOfficerDetail,
  StationOption,
} from '../services/patrolUnitService';
import {
  Car, Search, RefreshCw, MapPin, Building2, CheckCircle, AlertCircle
} from 'lucide-react';

// ─── Status Config ─────────────────────────────────────────────────────────────
const STATUS_CFG: Record<string, { label: string; dot: string; badge: string }> = {
  AVAILABLE:  { label: 'Available',  dot: 'bg-emerald-500', badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  RESPONDING: { label: 'Responding', dot: 'bg-blue-500',    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
  ON_SCENE:   { label: 'On Scene',   dot: 'bg-amber-500',   badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  OFF_DUTY:   { label: 'Off Duty',   dot: 'bg-slate-500',   badge: 'bg-slate-500/15 text-slate-400 border-slate-500/30' },
  OFFLINE:    { label: 'Offline',    dot: 'bg-red-500',     badge: 'bg-red-500/15 text-red-400 border-red-500/30' },
};

interface Toast {
  type: 'success' | 'error';
  message: string;
}

export const Patrols: React.FC = () => {
  const [officers, setOfficers] = useState<PatrolOfficerDetail[]>([]);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterStation, setFilterStation] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  const showToast = (type: Toast['type'], message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setIsLoading(true);
    setIsRefreshing(true);
    try {
      const [offs, stats] = await Promise.all([
        adminPatrolUnitService.getOfficers(filterStation ? { station_id: filterStation } : undefined),
        adminPatrolUnitService.getStations(),
      ]);
      setOfficers(offs);
      setStations(stats);
      setLastUpdated(new Date());
    } catch {
      showToast('error', 'Failed to load patrol monitoring data.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filterStation]);

  useEffect(() => {
    loadData();
    // Auto-refresh monitoring telemetry every 15 seconds
    const interval = setInterval(() => loadData(true), 15000);
    return () => clearInterval(interval);
  }, [loadData]);

  const filtered = officers.filter(o => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      o.officerName.toLowerCase().includes(q) ||
      o.badgeNumber.toLowerCase().includes(q) ||
      (o.unitName || '').toLowerCase().includes(q) ||
      (o.stationName || '').toLowerCase().includes(q);
    const matchStatus = !filterStatus || o.availabilityStatus === filterStatus;
    return matchSearch && matchStatus;
  });

  const available  = officers.filter(o => o.availabilityStatus === 'AVAILABLE').length;
  const responding = officers.filter(o => o.availabilityStatus === 'RESPONDING').length;
  const onScene    = officers.filter(o => o.availabilityStatus === 'ON_SCENE').length;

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

      {/* Header */}
      <Header
        title="Mobile Patrol Units"
        subtitle="Live Command Center Patrol Unit Telemetry & Operational Monitoring"
        onRefresh={() => loadData(true)}
        isRefreshing={isRefreshing}
        lastUpdated={lastUpdated}
      />

      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {/* Statistics Overview Cards */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Total Patrol Units / Officers', value: officers.length, color: 'text-slate-200', bg: 'bg-slate-900 border-slate-800' },
            { label: 'Available Units',              value: available,       color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20' },
            { label: 'Responding',                   value: responding,      color: 'text-blue-400',    bg: 'bg-blue-500/10 border-blue-500/20' },
            { label: 'On Scene',                     value: onScene,         color: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/20' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} border rounded-2xl p-4 text-center shadow-lg`}>
              <p className={`text-2xl font-black ${s.color}`}>{s.value}</p>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Toolbar: Search & Operational Filters (Pure Monitoring) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-2.5 flex-wrap">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search patrol unit, officer, badge number, or station..."
                className="w-full pl-9 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">All Statuses</option>
              {Object.entries(STATUS_CFG).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>

            <select
              value={filterStation}
              onChange={e => setFilterStation(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 max-w-[200px]"
            >
              <option value="">All Police Stations</option>
              {stations.map(s => (
                <option key={s.id} value={s.id}>{s.station_name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-bold text-slate-300">{filtered.length}</span> of <span className="font-bold text-slate-300">{officers.length}</span> units active
          </div>
        </div>

        {/* Patrol Units & Officers Monitoring Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <RefreshCw className="w-6 h-6 text-indigo-400 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <Car className="w-12 h-12 mx-auto mb-3 text-slate-700" />
              <p className="text-sm font-semibold text-slate-500">
                {officers.length === 0
                  ? 'No patrol units or officers registered in the system.'
                  : 'No patrol records match the search filters.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-800/60 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-extrabold text-[10px]">
                    <th className="py-3.5 px-4">Patrol Unit</th>
                    <th className="py-3.5 px-4">Officer Name</th>
                    <th className="py-3.5 px-4">Badge Number</th>
                    <th className="py-3.5 px-4">Assigned Police Station</th>
                    <th className="py-3.5 px-4">Operational Status</th>
                    <th className="py-3.5 px-4">Live GPS Location</th>
                    <th className="py-3.5 px-4 text-right">Last Telemetry Update</th>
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
                            <span>
                              {officer.unitName || (
                                <span className="text-slate-500 font-normal italic">Unassigned Unit</span>
                              )}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-100">{officer.officerName}</td>
                        <td className="py-3.5 px-4 font-mono text-slate-300">{officer.badgeNumber}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="text-slate-300">{officer.stationName || '—'}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full border w-fit ${cfg.badge}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${officer.availabilityStatus === 'AVAILABLE' ? 'animate-pulse' : ''}`} />
                            {cfg.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-blue-400">
                          {officer.currentLatitude && officer.currentLongitude ? (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-red-400 shrink-0" />
                              <span>
                                {officer.currentLatitude.toFixed(4)}, {officer.currentLongitude.toFixed(4)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-600 italic">No GPS signal</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-400">
                          {officer.locationUpdatedAt
                            ? new Date(officer.locationUpdatedAt).toLocaleTimeString()
                            : 'Active'}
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
    </div>
  );
};
