import { api } from './api';

export interface ReportSummary {
  total_incidents: number;
  resolved_incidents: number;
  active_incidents: number;
  cancelled_incidents: number;
  resolution_rate: number;
  avg_response_time_minutes: number;
  avg_resolution_time_minutes: number;
  sla_compliance_rate: number;
  top_category: {
    type: string;
    label: string;
    count: number;
    percentage: number;
    color: string;
  } | null;
}

export interface CategoryBreakdown {
  type: string;
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface StationReportStat {
  id: string;
  station_name: string;
  station_code: string;
  total_incidents: number;
  resolved_incidents: number;
  active_incidents: number;
  resolution_rate: number;
}

export interface ReportIncidentItem {
  id: string;
  reference_number: string;
  emergency_type: string;
  call_method?: 'VOICE_CALL' | 'PHONE_CALL';
  status: string;
  citizen_name: string;
  citizen_mobile: string;
  station_name: string;
  station_code: string;
  patrol_name: string;
  patrol_badge: string;
  reported_at: string;
  resolved_at: string | null;
  duration_minutes: number | null;
  description: string;
  resolution_outcome: string;
}

export interface ReportAnalyticsData {
  summary: ReportSummary;
  categories: CategoryBreakdown[];
  stations: StationReportStat[];
  incidents: ReportIncidentItem[];
}

export interface ReportFilterParams {
  date_range?: string;
  station_id?: string;
  emergency_type?: string;
  call_method?: string;
}

export const reportService = {
  async getAnalytics(filters?: ReportFilterParams): Promise<ReportAnalyticsData> {
    const params: Record<string, any> = {};
    if (filters?.date_range && filters.date_range !== 'ALL') {
      params.date_range = filters.date_range;
    }
    if (filters?.station_id && filters.station_id !== 'ALL') {
      params.station_id = filters.station_id;
    }
    if (filters?.emergency_type && filters.emergency_type !== 'ALL') {
      params.emergency_type = filters.emergency_type;
    }
    if (filters?.call_method && filters.call_method !== 'ALL') {
      params.call_method = filters.call_method;
    }

    const isStation = typeof window !== 'undefined' && window.location.pathname.startsWith('/station');
    const endpoint = isStation ? '/station/reports/analytics' : '/admin/reports/analytics';

    const res = await api.get(endpoint, { params });
    return res.data.data;
  },

  /**
   * Generates and downloads a clean, Excel-compatible CSV report with UTF-8 BOM
   */
  exportToCSV(data: ReportAnalyticsData, periodLabel: string) {
    const rows: string[] = [];

    // Header metadata
    rows.push('PHILIPPINE NATIONAL POLICE - EMERGENCYLINK COMMAND CENTER');
    rows.push(`INCIDENT ANALYTICS & OPERATIONS REPORT`);
    rows.push(`Generated: ${new Date().toLocaleString()}`);
    rows.push(`Report Filter Period: ${periodLabel}`);
    rows.push('');

    // Summary KPIs
    rows.push('--- EXECUTIVE OPERATIONAL SUMMARY ---');
    rows.push(`Total Incidents Logged,${data.summary.total_incidents}`);
    rows.push(`Resolved Incidents,${data.summary.resolved_incidents}`);
    rows.push(`Active Incidents,${data.summary.active_incidents}`);
    rows.push(`Resolution Success Rate,${data.summary.resolution_rate}%`);
    rows.push(`Average Response Time,${data.summary.avg_response_time_minutes} Mins`);
    rows.push(`Average Resolution Time,${data.summary.avg_resolution_time_minutes} Mins`);
    rows.push(`SLA Compliance Rate (<5 mins),${data.summary.sla_compliance_rate}%`);
    rows.push('');

    // Category Breakdown
    rows.push('--- CATEGORY BREAKDOWN ---');
    rows.push('Emergency Category,Dispatches,Percentage');
    data.categories.forEach((cat) => {
      rows.push(`"${cat.label}",${cat.count},${cat.percentage}%`);
    });
    rows.push('');

    // Station Breakdown
    rows.push('--- POLICE SECTOR / STATION BREAKDOWN ---');
    rows.push('Station Code,Station Name,Total Incidents,Resolved,Active,Resolution Rate');
    data.stations.forEach((st) => {
      rows.push(
        `"${st.station_code}","${st.station_name}",${st.total_incidents},${st.resolved_incidents},${st.active_incidents},${st.resolution_rate}%`
      );
    });
    rows.push('');

    // Detailed Incidents Log
    rows.push('--- DETAILED INCIDENT LOGS ---');
    rows.push(
      'Reference No,Call Method,Emergency Type,Status,Citizen Informant,Citizen Contact,Assigned Station,Patrol Unit,Reported At,Resolved At,Duration (Mins),Outcome,Description'
    );

    data.incidents.forEach((inc) => {
      const escape = (str?: string | null) => `"${(str || '').replace(/"/g, '""')}"`;
      const callLabel = inc.call_method === 'PHONE_CALL' ? 'Phone Call' : 'Voice Call';
      rows.push([
        escape(inc.reference_number),
        escape(callLabel),
        escape(inc.emergency_type),
        escape(inc.status),
        escape(inc.citizen_name),
        escape(inc.citizen_mobile),
        escape(inc.station_name),
        escape(inc.patrol_name),
        escape(inc.reported_at ? new Date(inc.reported_at).toLocaleString() : ''),
        escape(inc.resolved_at ? new Date(inc.resolved_at).toLocaleString() : 'Pending'),
        inc.duration_minutes !== null ? inc.duration_minutes : 'N/A',
        escape(inc.resolution_outcome || 'N/A'),
        escape(inc.description),
      ].join(','));
    });

    // Create blob with UTF-8 BOM (\uFEFF) so Excel opens accents and symbols correctly
    const csvContent = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `PNP_EmergencyLink_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
