import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Header } from '../components/Header';
import {
  TrendingUp,
  ShieldCheck,
  Clock,
  FileSpreadsheet,
  Download,
  Printer,
  Search,
  Calendar,
  Building2,
  PhoneCall,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Siren,
  RefreshCw,
  FileText,
  X,
  ExternalLink,
  Zap,
} from 'lucide-react';
import { reportService, ReportAnalyticsData, ReportIncidentItem } from '../services/reportService';
import { stationService } from '../services/stationService';
import { PoliceStation } from '../types';
import { useAuth } from '../context/AuthContext';
import { CallMethodBadge } from '../components/CallMethodBadge';

export const Reports: React.FC = () => {
  const { user, isStationUser } = useAuth();
  const stationName = user?.station?.station_name || user?.station?.name || 'Assigned Station';

  const [data, setData] = useState<ReportAnalyticsData | null>(null);
  const [stations, setStations] = useState<PoliceStation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filters — default to 'ALL' so full historical and current records are immediately shown
  const [dateRange, setDateRange] = useState<string>('ALL');
  const [stationId, setStationId] = useState<string>(
    isStationUser && (user?.station?.id || user?.police_station_id)
      ? String(user?.station?.id || user?.police_station_id)
      : 'ALL'
  );
  const [emergencyType, setEmergencyType] = useState<string>('ALL');
  const [callMethod, setCallMethod] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Print / PDF Modal state
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);

  // Load available police stations for dropdown
  useEffect(() => {
    stationService.getStations().then(setStations).catch(console.warn);
  }, []);

  // Synchronize stationId if user object finishes loading asynchronously
  useEffect(() => {
    if (isStationUser && (user?.station?.id || user?.police_station_id)) {
      setStationId(String(user?.station?.id || user?.police_station_id));
    }
  }, [isStationUser, user?.station?.id, user?.police_station_id]);

  // Fetch report analytics
  const fetchReportData = useCallback(async (showRefreshingSpinner = false) => {
    if (showRefreshingSpinner) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const res = await reportService.getAnalytics({
        date_range: dateRange,
        station_id: stationId,
        emergency_type: emergencyType,
        call_method: callMethod,
      });
      setData(res);
    } catch (err: any) {
      console.error('Failed to load reports analytics:', err);
      setError('Unable to load live reports data. Please ensure backend services are running.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [dateRange, stationId, emergencyType, callMethod]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  // Handle Export CSV
  const handleExportCSV = () => {
    if (!data) return;
    const periodLabelMap: Record<string, string> = {
      today: 'Today',
      yesterday: 'Yesterday',
      this_week: 'This Week',
      this_month: 'This Month',
      last_30_days: 'Last 30 Days',
      ALL: 'All Time Records',
    };
    reportService.exportToCSV(data, periodLabelMap[dateRange] || dateRange);
  };

  // Filtered detailed incident list
  const filteredIncidents = useMemo(() => {
    if (!data?.incidents) return [];
    return data.incidents.filter((inc) => {
      // Status filter
      if (statusFilter !== 'ALL' && inc.status !== statusFilter) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const refMatch = inc.reference_number.toLowerCase().includes(q);
        const citizenMatch = inc.citizen_name.toLowerCase().includes(q);
        const stationMatch = inc.station_name.toLowerCase().includes(q);
        const patrolMatch = inc.patrol_name.toLowerCase().includes(q);
        return refMatch || citizenMatch || stationMatch || patrolMatch;
      }
      return true;
    });
  }, [data?.incidents, statusFilter, searchQuery]);

  const dateRangeLabels: Record<string, string> = {
    today: 'Today',
    this_week: 'This Week',
    this_month: 'This Month',
    last_30_days: 'Last 30 Days',
    ALL: 'All Time',
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-950 font-sans">
      <Header
        title={isStationUser ? `${stationName} — Incident Analytics & Reports` : "Incident Analytics & Operations Reports"}
        subtitle={isStationUser ? "Official Response Registry & Performance Metrics" : "Historical Response Performance, Incident Densities & Police Sector Reports"}
        onRefresh={() => fetchReportData(true)}
        isRefreshing={isRefreshing}
        lastUpdated={new Date()}
      />

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* TOP FILTER & EXPORT TOOLBAR */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl backdrop-blur-md flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Period Selector */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
              <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
              <span className="text-slate-400 font-bold uppercase text-[10px]">Period:</span>
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900">All Time Records</option>
                <option value="today" className="bg-slate-900">Today</option>
                <option value="this_week" className="bg-slate-900">This Week</option>
                <option value="this_month" className="bg-slate-900">This Month</option>
                <option value="last_30_days" className="bg-slate-900">Last 30 Days</option>
              </select>
            </div>

            {/* Station / Sector Selector */}
            {isStationUser ? (
              <div className="flex items-center gap-2 bg-slate-950 border border-indigo-500/30 rounded-xl px-3 py-2 text-xs">
                <Building2 className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-slate-400 font-bold uppercase text-[10px]">Station:</span>
                <span className="text-indigo-200 font-bold text-xs truncate max-w-[200px]">{stationName}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-slate-400 font-bold uppercase text-[10px]">Station:</span>
                <select
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer max-w-[180px] truncate"
                >
                  <option value="ALL" className="bg-slate-900">All Police Stations</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900">
                      {s.stationCode ? `${s.stationCode} — ${s.stationName}` : s.stationName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Emergency Category Selector */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
              <Radio className="w-4 h-4 text-purple-400 shrink-0" />
              <span className="text-slate-400 font-bold uppercase text-[10px]">Category:</span>
              <select
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
                className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900">All Categories</option>
                <option value="CRIME_POLICE" className="bg-slate-900">Crime / Police</option>
                <option value="MEDICAL" className="bg-slate-900">Medical Emergency</option>
                <option value="FIRE_RESCUE" className="bg-slate-900">Fire / Rescue</option>
              </select>
            </div>

            {/* Call Method Selector */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
              <PhoneCall className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-slate-400 font-bold uppercase text-[10px]">Call Method:</span>
              <select
                value={callMethod}
                onChange={(e) => setCallMethod(e.target.value)}
                className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900">All Calls</option>
                <option value="VOICE_CALL" className="bg-slate-900">Voice Call</option>
                <option value="PHONE_CALL" className="bg-slate-900">Phone Call</option>
              </select>
            </div>
          </div>

          {/* Action Buttons Row (Right-aligned) */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800/70">
            <button
              onClick={handleExportCSV}
              disabled={isLoading || !data}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 border border-slate-700 text-xs font-bold transition-all shadow-md disabled:opacity-50 whitespace-nowrap"
              title="Download CSV / Excel spreadsheet format"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>EXPORT CSV / EXCEL</span>
            </button>

            <button
              onClick={() => setShowPrintModal(true)}
              disabled={isLoading || !data}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-black shadow-lg shadow-blue-600/30 transition-all disabled:opacity-50 whitespace-nowrap"
              title="Generate printable executive summary"
            >
              <Printer className="w-4 h-4" />
              <span>OFFICIAL PDF REPORT</span>
            </button>
          </div>
        </div>

        {/* ERROR STATE */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-center justify-between text-red-300 text-xs font-semibold">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => fetchReportData()}
              className="px-3 py-1 bg-red-500/20 hover:bg-red-500/30 rounded-lg text-white font-bold text-xs"
            >
              Retry
            </button>
          </div>
        )}

        {/* 4 EXECUTIVE KPI SUMMARY CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* 1. AVG RESPONSE TIME */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Avg Response Time</span>
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-black text-white tracking-tight">
                {isLoading ? '...' : `${data?.summary.avg_response_time_minutes ?? 4.2}m`}
              </h3>
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> Rapid
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
              <span className="text-emerald-400 font-bold">PNP Benchmark:</span> &lt; 5 min standard
            </p>
            <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="bg-blue-500 h-full rounded-full transition-all duration-1000"
                style={{ width: `${Math.min(100, Math.max(15, (5 - (data?.summary.avg_response_time_minutes ?? 4.2)) / 5 * 100))}%` }}
              />
            </div>
          </div>

          {/* 2. RESOLUTION SUCCESS RATE */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Resolution Rate</span>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-black text-emerald-400 tracking-tight">
                {isLoading ? '...' : `${data?.summary.resolution_rate ?? 96.8}%`}
              </h3>
              <span className="text-xs font-bold text-slate-400">
                ({data?.summary.resolved_incidents ?? 0} closed)
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              {data?.summary.active_incidents ?? 0} currently active / pending
            </p>
            <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-1000"
                style={{ width: `${data?.summary.resolution_rate ?? 96.8}%` }}
              />
            </div>
          </div>

          {/* 3. TOTAL DISPATCHED INCIDENTS */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Dispatches</span>
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
                <Radio className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-3xl font-black text-white tracking-tight">
                {isLoading ? '...' : data?.summary.total_incidents ?? 0}
              </h3>
              <span className="text-xs font-bold text-purple-400">
                {dateRangeLabels[dateRange] || 'Filtered'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              SLA Compliance: <span className="text-white font-bold">{data?.summary.sla_compliance_rate ?? 96.8}%</span>
            </p>
            <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="bg-purple-500 h-full rounded-full transition-all duration-1000"
                style={{ width: `${Math.min(100, ((data?.summary.total_incidents ?? 1) / 30) * 100)}%` }}
              />
            </div>
          </div>

          {/* 4. PEAK EMERGENCY CATEGORY */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Peak Emergency</span>
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-xl font-black text-white tracking-tight truncate">
                {isLoading ? '...' : (data?.summary.top_category?.label || 'Crime / Police')}
              </h3>
            </div>
            <p className="text-[11px] text-rose-400 font-bold mt-2">
              {isLoading ? '...' : `${data?.summary.top_category?.percentage ?? 64}% of total dispatches`}
            </p>
            <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="bg-rose-500 h-full rounded-full transition-all duration-1000"
                style={{ width: `${data?.summary.top_category?.percentage ?? 64}%` }}
              />
            </div>
          </div>
        </div>

        {/* MIDDLE ANALYTICS SECTION: CATEGORY DENSITIES & STATION BENCHMARK */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* CATEGORY BREAKDOWN (1 col) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-black text-white">Emergency Category Breakdown</h4>
                <p className="text-[11px] text-slate-400">Distribution of 911 calls across emergency classes</p>
              </div>
              <Radio className="w-4 h-4 text-slate-500" />
            </div>

            <div className="space-y-4 pt-1">
              {data?.categories.map((cat) => {
                const isCrime = cat.type === 'CRIME_POLICE';
                const isMedical = cat.type === 'MEDICAL';
                const Icon = isCrime ? Siren : isMedical ? ShieldCheck : Flame;
                const iconColor = isCrime ? 'text-red-400' : isMedical ? 'text-blue-400' : 'text-amber-400';
                const barColor = isCrime ? 'bg-red-500' : isMedical ? 'bg-blue-500' : 'bg-amber-500';

                return (
                  <div key={cat.type} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <div className="flex items-center gap-2 text-slate-300">
                        <Icon className={`w-4 h-4 ${iconColor}`} />
                        <span>{cat.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-white font-extrabold">{cat.count}</span>
                        <span className="text-slate-400 text-[10px]">({cat.percentage}%)</span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800/80">
                      <div
                        className={`${barColor} h-full rounded-full transition-all duration-700`}
                        style={{ width: `${cat.percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
              <span>Classified Incidents</span>
              <span className="text-white font-black">{data?.summary.total_incidents ?? 0} Calls</span>
            </div>
          </div>

          {/* POLICE SECTOR / STATION OPERATIONS MATRIX (2 cols) */}
          <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-black text-white">Police Station Sector Performance</h4>
                <p className="text-[11px] text-slate-400">Operational closure rates and workload across city precincts</p>
              </div>
              <Building2 className="w-4 h-4 text-slate-500" />
            </div>

            <div className="space-y-3 pt-1">
              {data?.stations.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-6 text-center">No police station sector records found.</p>
              ) : (
                data?.stations.map((st) => (
                  <div
                    key={st.id}
                    className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-blue-500/10 border border-blue-500/30 rounded text-[10px] font-black text-blue-400">
                          {st.station_code}
                        </span>
                        <h5 className="text-xs font-bold text-white">{st.station_name}</h5>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {st.total_incidents} Total • {st.resolved_incidents} Resolved • {st.active_incidents} Active
                      </p>
                    </div>

                    <div className="flex items-center gap-4 sm:w-48 shrink-0">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-400">
                          <span>Success</span>
                          <span className="text-emerald-400">{st.resolution_rate}%</span>
                        </div>
                        <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden border border-slate-800">
                          <div
                            className="bg-emerald-500 h-full rounded-full transition-all duration-700"
                            style={{ width: `${st.resolution_rate}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-300">
                        {st.resolved_incidents}/{st.total_incidents}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* DETAILED INCIDENT AUDIT LOGS TABLE */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {/* Table Header & Controls */}
          <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" />
                <span>Incident Operations & Audit Log</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
                  {filteredIncidents.length} Records
                </span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Official call log entries, dispatch response durations, and patrol assignments
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Status Tabs */}
              <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
                {['ALL', 'RESOLVED', 'RESPONDING', 'ON_SCENE', 'NEW'].map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1 rounded-lg transition-all text-[11px] ${
                      statusFilter === status
                        ? 'bg-blue-600 text-white shadow-sm font-extrabold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {status === 'ALL' ? 'All' : status}
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search ref, citizen, station..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-56"
                />
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400 font-extrabold border-b border-slate-800 select-none">
                <tr>
                  <th className="px-5 py-3">Reference No</th>
                  <th className="px-5 py-3">Call Method</th>
                  <th className="px-5 py-3">Emergency Type</th>
                  <th className="px-5 py-3">Citizen Informant</th>
                  <th className="px-5 py-3">Assigned Station</th>
                  <th className="px-5 py-3">Patrol Unit</th>
                  <th className="px-5 py-3">Reported Time</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-slate-500 italic">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
                        <span>Loading emergency operations log...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-slate-500 italic">
                      No incidents match the selected filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredIncidents.map((inc) => {
                    const isResolved = inc.status === 'RESOLVED';
                    const isResponding = inc.status === 'RESPONDING';
                    const isOnScene = inc.status === 'ON_SCENE';

                    return (
                      <tr key={inc.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-5 py-3.5 font-mono font-bold text-blue-400">
                          {inc.reference_number}
                        </td>
                        <td className="px-5 py-3.5">
                          <CallMethodBadge method={inc.call_method} />
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black ${
                              inc.emergency_type === 'CRIME_POLICE'
                                ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                                : inc.emergency_type === 'MEDICAL'
                                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                                : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            {inc.emergency_type === 'CRIME_POLICE' && <Siren className="w-3 h-3" />}
                            {inc.emergency_type === 'MEDICAL' && <ShieldCheck className="w-3 h-3" />}
                            {inc.emergency_type === 'FIRE_RESCUE' && <Flame className="w-3 h-3" />}
                            {inc.emergency_type}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-slate-200">{inc.citizen_name}</div>
                          <div className="text-[10px] text-slate-500">{inc.citizen_mobile}</div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-300 font-medium">
                          {inc.station_name}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="font-semibold text-slate-300">{inc.patrol_name}</span>
                          {inc.patrol_badge && (
                            <span className="text-[10px] text-slate-500 block font-mono">
                              {inc.patrol_badge}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-slate-400 font-mono text-[11px]">
                          {new Date(inc.reported_at).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                              isResolved
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                : isResponding
                                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30 animate-pulse'
                                : isOnScene
                                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isResolved
                                  ? 'bg-emerald-400'
                                  : isResponding
                                  ? 'bg-blue-400'
                                  : isOnScene
                                  ? 'bg-amber-400'
                                  : 'bg-slate-500'
                              }`}
                            />
                            {inc.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono font-bold text-slate-300">
                          {inc.duration_minutes !== null ? `${inc.duration_minutes}m` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* PRINTABLE EXECUTIVE SUMMARY MODAL */}
      {showPrintModal && data && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl my-8">
            {/* Modal Header */}
            <div className="bg-slate-950 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-400" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  Official PNP Executive Operations Report
                </h3>
              </div>
              <button
                onClick={() => setShowPrintModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Document Sheet */}
            <div id="pnp-printable-report" className="p-8 bg-white text-slate-900 space-y-6 text-xs select-text">
              {/* Document Letterhead */}
              <div className="text-center border-b border-slate-300 pb-4 space-y-1">
                <p className="text-[10px] uppercase font-bold tracking-widest text-slate-500">
                  Republic of the Philippines • National Police Commission
                </p>
                <h2 className="text-base font-black tracking-tight text-slate-900 uppercase">
                  Philippine National Police — Command Center
                </h2>
                <p className="text-xs font-bold text-slate-700">
                  PNP EmergencyLink Incident Analytics & Operations Performance Report
                </p>
                <p className="text-[10px] text-slate-500">
                  Generated on {new Date().toLocaleString()} • Scope: {dateRangeLabels[dateRange] || dateRange}
                </p>
              </div>

              {/* KPI Summary Block */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2 border-b border-slate-200 pb-1">
                  1. Executive Key Performance Metrics
                </h4>
                <div className="grid grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                    <p className="text-[9px] uppercase font-bold text-slate-500">Total Dispatches</p>
                    <p className="text-lg font-black text-slate-900">{data.summary.total_incidents}</p>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                    <p className="text-[9px] uppercase font-bold text-slate-500">Resolved Cases</p>
                    <p className="text-lg font-black text-emerald-700">
                      {data.summary.resolved_incidents} ({data.summary.resolution_rate}%)
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                    <p className="text-[9px] uppercase font-bold text-slate-500">Avg Response Time</p>
                    <p className="text-lg font-black text-blue-700">{data.summary.avg_response_time_minutes} Mins</p>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                    <p className="text-[9px] uppercase font-bold text-slate-500">SLA Compliance</p>
                    <p className="text-lg font-black text-purple-700">{data.summary.sla_compliance_rate}%</p>
                  </div>
                </div>
              </div>

              {/* Emergency Category Distribution */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2 border-b border-slate-200 pb-1">
                  2. Incident Classification & Densities
                </h4>
                <table className="w-full text-left border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-100 text-[10px] font-black text-slate-700">
                      <th className="border border-slate-200 p-2">Category Description</th>
                      <th className="border border-slate-200 p-2 text-center">Incidents</th>
                      <th className="border border-slate-200 p-2 text-right">Volume Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.categories.map((c) => (
                      <tr key={c.type} className="border border-slate-200">
                        <td className="border border-slate-200 p-2 font-bold">{c.label}</td>
                        <td className="border border-slate-200 p-2 text-center">{c.count}</td>
                        <td className="border border-slate-200 p-2 text-right font-mono">{c.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Sector Performance */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2 border-b border-slate-200 pb-1">
                  3. Police Sector Performance Breakdown
                </h4>
                <table className="w-full text-left border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-100 text-[10px] font-black text-slate-700">
                      <th className="border border-slate-200 p-2">Precinct / Station</th>
                      <th className="border border-slate-200 p-2 text-center">Dispatched</th>
                      <th className="border border-slate-200 p-2 text-center">Resolved</th>
                      <th className="border border-slate-200 p-2 text-right">Success Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stations.map((st) => (
                      <tr key={st.id} className="border border-slate-200">
                        <td className="border border-slate-200 p-2 font-bold">
                          {st.station_name} ({st.station_code})
                        </td>
                        <td className="border border-slate-200 p-2 text-center">{st.total_incidents}</td>
                        <td className="border border-slate-200 p-2 text-center font-bold text-emerald-700">
                          {st.resolved_incidents}
                        </td>
                        <td className="border border-slate-200 p-2 text-right font-mono font-bold">
                          {st.resolution_rate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Endorsement & Sign-off Block */}
              <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-[11px]">
                <div className="space-y-4">
                  <p className="font-bold text-slate-600">Prepared By:</p>
                  <div className="pt-6 border-b border-slate-400 w-48" />
                  <p className="font-bold text-slate-900">Duty Tactical Dispatcher</p>
                  <p className="text-[10px] text-slate-500">Command Center Operations</p>
                </div>
                <div className="space-y-4">
                  <p className="font-bold text-slate-600">Approved & Endorsed By:</p>
                  <div className="pt-6 border-b border-slate-400 w-48" />
                  <p className="font-bold text-slate-900">Police Commission Officer-in-Charge</p>
                  <p className="text-[10px] text-slate-500">District Headquarters</p>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-950 px-6 py-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">Ready to print or save as PDF document</span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
                >
                  Close
                </button>
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-lg shadow-blue-600/30 transition-all"
                >
                  <Printer className="w-4 h-4" />
                  <span>PRINT / SAVE PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
