import React, { useState } from 'react';
import {
  UserCheck,
  Flame,
  AlertTriangle,
  Box,
  DoorOpen,
  Check,
  X,
  Eye,
  Sparkles,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { Button } from '../ui/Button';
import { Modal } from './Modal';

export function DetectionTable({
  detections = [],
  onConfirm,
  onDismiss,
  actionLoading = {},
}) {
  const [activeDetection, setActiveDetection] = useState(null);
  const [imgError, setImgError] = useState(false);

  const getTypeIcon = (type) => {
    switch (type) {
      case 'Victim':
        return <UserCheck className="w-4 h-4 text-rose-500" />;
      case 'Fire':
        return <Flame className="w-4 h-4 text-rose-500" />;
      case 'Gas Cylinder':
        return <AlertTriangle className="w-4 h-4 text-amber-500" />;
      case 'Debris':
        return <Box className="w-4 h-4 text-slate-400" />;
      case 'Emergency Exit':
        return <DoorOpen className="w-4 h-4 text-emerald-500" />;
      default:
        return <Sparkles className="w-4 h-4 text-cyan-500" />;
    }
  };

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-3 px-4 font-semibold">Time</th>
              <th className="py-3 px-4 font-semibold">Source</th>
              <th className="py-3 px-4 font-semibold">Type</th>
              <th className="py-3 px-4 font-semibold">Confidence</th>
              <th className="py-3 px-4 font-semibold">Location</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {detections.map((det) => (
              <tr
                key={det.id}
                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 tabular-nums">
                  {det.timestamp}
                </td>

                <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-white">
                  {det.analysis_source === 'OLLAMA_VISION_LLM' ? (
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/25 text-cyan-600 dark:text-cyan-400 text-[11px]">
                      AI Vision
                    </span>
                  ) : det.analysis_source === 'GAZEBO_YOLO' ? (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-[11px]">
                      {det.robotName || 'Gazebo YOLO'}
                    </span>
                  ) : (
                    det.robotName
                  )}
                </td>

                <td className="py-3.5 px-4">
                  <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                    <span className="p-1 rounded bg-slate-100 dark:bg-slate-800">
                      {getTypeIcon(det.type)}
                    </span>
                    <span>{det.type}</span>
                  </div>
                </td>

                <td className="py-3.5 px-4 font-semibold tabular-nums">
                  <span
                    className={
                      det.confidence >= 0.9
                        ? 'text-emerald-500'
                        : det.confidence >= 0.75
                        ? 'text-cyan-500'
                        : 'text-amber-500'
                    }
                  >
                    {Math.round(det.confidence * 100)}%
                  </span>
                </td>

                <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate" title={det.location.sector}>
                  {det.location.sector}
                </td>

                <td className="py-3.5 px-4">
                  <StatusBadge status={det.status} />
                </td>

                <td className="py-3.5 px-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {det.status === 'PENDING' && (
                      <>
                        <button
                          onClick={() => onConfirm && onConfirm(det.id)}
                          disabled={!!actionLoading[`det_${det.id}_CONFIRMED`] || !!actionLoading[`det_${det.id}_DISMISSED`]}
                          title="Confirm Detection"
                          className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-50 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDismiss && onDismiss(det.id)}
                          disabled={!!actionLoading[`det_${det.id}_CONFIRMED`] || !!actionLoading[`det_${det.id}_DISMISSED`]}
                          title="Dismiss Detection"
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-rose-600 dark:text-rose-400 border border-rose-500/30 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => {
                        setImgError(false);
                        setActiveDetection(det);
                      }}
                      title="View Details"
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detection Detail Modal */}
      {activeDetection && (
        <Modal
          isOpen={!!activeDetection}
          onClose={() => setActiveDetection(null)}
          title={`${activeDetection.type} Detection`}
          subtitle={`${activeDetection.robotName} • ${activeDetection.timestamp}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center">
              {activeDetection.imageUrl && !imgError ? (
                <img
                  src={activeDetection.imageUrl}
                  alt="Detection frame"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-6 text-xs text-slate-400 space-y-1">
                  <div className="font-semibold text-slate-300">No Image Attached</div>
                  <div className="text-slate-500">
                    Recorded from sensor coordinates without photographic media.
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block mb-0.5">Location</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  {activeDetection.location.x !== null
                    ? `(${activeDetection.location.x}m, ${activeDetection.location.y}m)`
                    : activeDetection.location.sector}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block mb-0.5">Confidence</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 block tabular-nums">
                  {Math.round(activeDetection.confidence * 100)}% • {activeDetection.sensor}
                </span>
              </div>
            </div>

            {activeDetection.evidence && (
              <div className="p-3 rounded-lg bg-cyan-500/5 border border-cyan-500/20 text-xs">
                <span className="text-cyan-600 dark:text-cyan-400 font-semibold block mb-1">
                  Visual Evidence
                </span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeDetection.evidence}
                </p>
              </div>
            )}

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-400 block mb-1">Notes</span>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeDetection.details}
              </p>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <StatusBadge status={activeDetection.status} />

              <div className="flex items-center gap-2">
                {activeDetection.status === 'PENDING' ? (
                  <>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        onDismiss(activeDetection.id);
                        setActiveDetection(null);
                      }}
                      className="text-xs"
                    >
                      Dismiss
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => {
                        onConfirm(activeDetection.id);
                        setActiveDetection(null);
                      }}
                      className="text-xs"
                    >
                      Confirm
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveDetection(null)}
                    className="text-xs"
                  >
                    Close
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
