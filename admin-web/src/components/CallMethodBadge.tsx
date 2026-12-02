import React from 'react';
import { PhoneCall, Radio } from 'lucide-react';
import { CallMethod } from '../types';

export function getCallMethodLabel(method?: CallMethod | string): string {
  return method === 'PHONE_CALL' ? 'Phone Call' : 'Voice Call';
}

export const CallMethodBadge: React.FC<{ method?: CallMethod | string }> = ({ method }) => {
  const isPhone = method === 'PHONE_CALL';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black border whitespace-nowrap ${
        isPhone
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
          : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
      }`}
    >
      {isPhone ? <PhoneCall className="w-3 h-3 shrink-0" /> : <Radio className="w-3 h-3 shrink-0" />}
      <span>{isPhone ? 'Phone Call' : 'Voice Call'}</span>
    </span>
  );
};
