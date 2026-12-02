/**
 * Shared resolver distinguishing manual cellular SIM Phone Call reports (`PHONE_CALL`)
 * from internet Citizen App alerts (`VOICE_CALL`) without altering internet-based defaults.
 */
export function resolveIncidentCallerInfo(data: any): {
  callMethod: 'VOICE_CALL' | 'PHONE_CALL';
  callerName?: string;
  callerPhone?: string;
  citizenName: string;
  contactNumber: string;
} {
  const citizen = data?.citizen || {};
  const callMethod = data?.call_method === 'PHONE_CALL' ? 'PHONE_CALL' : 'VOICE_CALL';
  const rawCallerName = data?.caller_name ? String(data.caller_name).trim() : '';
  const rawCallerPhone = data?.caller_phone ? String(data.caller_phone).trim() : '';

  const citizenName =
    callMethod === 'PHONE_CALL'
      ? rawCallerName || citizen.full_name || citizen.name || data?.citizen_name || ''
      : citizen.full_name || citizen.name || data?.citizen_name || 'Citizen Informant';

  const contactNumber =
    callMethod === 'PHONE_CALL'
      ? rawCallerPhone || citizen.mobile_number || data?.citizen_mobile || ''
      : citizen.mobile_number || data?.citizen_mobile || '';

  return {
    callMethod,
    callerName: rawCallerName || undefined,
    callerPhone: rawCallerPhone || undefined,
    citizenName,
    contactNumber,
  };
}
