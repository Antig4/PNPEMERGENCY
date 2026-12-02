import React from 'react';
import { Archive } from 'lucide-react';

interface ArchiveConfirmModalProps {
  isOpen: boolean;
  referenceNumber?: string;
  isProcessing?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Shared confirmation modal shown before archiving an incident record
 * from the Command Center Incidents table or Admin Control Actions.
 */
export const ArchiveConfirmModal: React.FC<ArchiveConfirmModalProps> = ({
  isOpen,
  referenceNumber,
  isProcessing = false,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[10005] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-amber-700/50 rounded-2xl p-6 w-full max-w-md space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
            <Archive className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h4 className="text-sm font-black text-white">ARCHIVE INCIDENT RECORD</h4>
            {referenceNumber && (
              <p className="text-xs text-amber-400 font-mono">{referenceNumber}</p>
            )}
          </div>
        </div>
        <div className="bg-amber-900/20 border border-amber-700/40 rounded-xl p-3">
          <p className="text-xs text-amber-300 font-semibold">Move this record to Command Center Settings &gt; Archive?</p>
          <p className="text-xs text-slate-400 mt-1">
            Archived incidents are hidden from active operational logs and can be restored or permanently deleted from the Archive tab.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={isProcessing}
            className="flex-1 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            CANCEL
          </button>
          <button
            onClick={onConfirm}
            disabled={isProcessing}
            className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black transition-colors disabled:opacity-50"
          >
            {isProcessing ? 'ARCHIVING...' : 'YES, ARCHIVE RECORD'}
          </button>
        </div>
      </div>
    </div>
  );
};
