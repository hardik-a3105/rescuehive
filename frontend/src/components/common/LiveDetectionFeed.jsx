import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  RefreshCw,
  Maximize2,
  AlertTriangle,
  WifiOff,
  Loader2,
  UserCheck,
} from 'lucide-react';
import { fetchSimulatorLatestImageBlob } from '../../services/api/simulatorApi';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';
import { Button } from '../ui/Button';

export function LiveDetectionFeed({ simulatorStatus, onSync, syncing = false }) {
  const [imageUrl, setImageUrl] = useState(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [imgError, setImgError] = useState(null);
  const [enlarged, setEnlarged] = useState(false);

  const objectUrlRef = useRef(null);
  const lastHashRef = useRef(null);

  const loadLatestImage = async (force = false) => {
    if (!simulatorStatus?.image_available) {
      return;
    }
    const nextHash = simulatorStatus?.image_hash || simulatorStatus?.image_updated_at || 'static';
    if (!force && lastHashRef.current === nextHash && objectUrlRef.current) {
      return;
    }

    setLoadingImg(true);
    setImgError(null);
    try {
      const nextUrl = await fetchSimulatorLatestImageBlob();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = nextUrl;
      lastHashRef.current = nextHash;
      setImageUrl(nextUrl);
    } catch (err) {
      setImgError(err.message || 'Unable to load latest detection frame.');
    } finally {
      setLoadingImg(false);
    }
  };

  useEffect(() => {
    loadLatestImage(false);
  }, [simulatorStatus?.image_available, simulatorStatus?.image_hash, simulatorStatus?.image_updated_at]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const status = simulatorStatus?.status || 'OFFLINE';
  const telemetry = simulatorStatus?.telemetry || null;
  const detectionsList = telemetry?.detections || [];
  const robotPose = telemetry?.robot || null;

  const statusPillClass =
    status === 'CONNECTED'
      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
      : status === 'STALE' || status === 'RECONNECTING'
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700';

  return (
    <>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-sm text-slate-900 dark:text-white">
                Live Gazebo YOLO Detection Feed
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {simulatorStatus?.robot_name || 'Gazebo Rover'} • Annotated frames synced through backend
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full border text-xs font-medium ${statusPillClass}`}>
              {status}
            </span>
            {onSync && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await onSync();
                  loadLatestImage(true);
                }}
                disabled={syncing}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync Feed'}
              </Button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Annotated Image Frame */}
          <div className="lg:col-span-7">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
              {!simulatorStatus ? (
                <div className="text-center p-6 text-xs text-slate-400 flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-cyan-500" />
                  <span>Connecting to simulator bridge...</span>
                </div>
              ) : status === 'DISABLED' ? (
                <div className="text-center p-6 text-xs text-slate-400 space-y-1">
                  <div className="font-semibold text-slate-300">Simulator Sync Disabled</div>
                  <div>Enable auto-sync in Settings &gt; Simulation to receive live frames.</div>
                </div>
              ) : !simulatorStatus.connected && !imageUrl ? (
                <div className="text-center p-6 text-xs text-slate-400 space-y-2 flex flex-col items-center">
                  <WifiOff className="w-6 h-6 text-rose-400" />
                  <div className="font-semibold text-slate-300">Simulator Feed Offline</div>
                  <div className="max-w-sm text-slate-500">
                    {simulatorStatus.last_error || 'Remote simulation endpoint is unreachable.'}
                  </div>
                </div>
              ) : !simulatorStatus.image_available && !imageUrl ? (
                <div className="text-center p-6 text-xs text-slate-400 space-y-1">
                  {loadingImg ? (
                    <Loader2 className="w-5 h-5 animate-spin text-cyan-500 mx-auto" />
                  ) : (
                    <>
                      <div className="font-semibold text-slate-300">Waiting for Annotated Frame</div>
                      <div className="text-slate-500">No detection frame received yet.</div>
                    </>
                  )}
                </div>
              ) : imgError && !imageUrl ? (
                <div className="text-center p-6 text-xs text-rose-400">{imgError}</div>
              ) : (
                <>
                  <img
                    src={imageUrl}
                    alt="Latest YOLO detection from Gazebo"
                    onClick={() => setEnlarged(true)}
                    className="w-full h-full object-contain cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setEnlarged(true)}
                    className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs flex items-center gap-1.5 transition-colors"
                    title="Enlarge Image"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Enlarge
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Telemetry & Detected Objects */}
          <div className="lg:col-span-5 space-y-4 text-xs">
            {simulatorStatus?.is_stale && (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  {simulatorStatus.last_error || 'Telemetry may be stale.'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Detection State</span>
                <span className="font-semibold text-slate-900 dark:text-white mt-1 block">
                  {telemetry?.state || '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">People / Frames</span>
                <span className="font-semibold text-slate-900 dark:text-white mt-1 block tabular-nums">
                  {telemetry ? `${telemetry.people_detected} • Frame #${telemetry.frames_processed}` : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Robot Pose (X, Y, Yaw)</span>
                <span className="font-semibold text-slate-900 dark:text-white mt-1 block tabular-nums">
                  {robotPose
                    ? `(${robotPose.x.toFixed(2)}m, ${robotPose.y.toFixed(2)}m, ${((Number(robotPose.yaw || 0) * 180) / Math.PI).toFixed(0)}°)`
                    : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Front Obstacle</span>
                <span className="font-semibold text-slate-900 dark:text-white mt-1 block tabular-nums">
                  {telemetry?.front_obstacle_m !== undefined && telemetry?.front_obstacle_m !== null
                    ? `${telemetry.front_obstacle_m.toFixed(2)} m`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Detected Objects ({detectionsList.length})
                </span>
                <span className="text-[11px] text-slate-400">
                  {telemetry?.updated ? new Date(telemetry.updated).toLocaleTimeString() : '—'}
                </span>
              </div>

              {detectionsList.length === 0 ? (
                <p className="text-slate-500">No objects reported in current frame.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {detectionsList.map((det, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-medium tabular-nums"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      {det.class} ({Math.round((det.confidence ?? 0) * 100)}%)
                    </span>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-400 pt-1">
                Bounding boxes are drawn onto the JPEG frame by YOLO; raw box coordinates are not provided in status telemetry.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Enlarged Frame Modal */}
      {enlarged && imageUrl && (
        <Modal
          isOpen={enlarged}
          onClose={() => setEnlarged(false)}
          title="Gazebo YOLO Detection Frame"
          subtitle={`${simulatorStatus?.robot_name || 'Gazebo Rover'} • Frame #${telemetry?.frames_processed ?? '—'} • ${
            telemetry?.updated ? new Date(telemetry.updated).toLocaleString() : ''
          }`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-4">
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center max-h-[70vh]">
              <img
                src={imageUrl}
                alt="Enlarged Gazebo YOLO detection"
                className="w-full h-full object-contain max-h-[70vh]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={status} />
                {detectionsList.map((det, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 border border-rose-500/25 font-medium tabular-nums"
                  >
                    {det.class}: {Math.round((det.confidence ?? 0) * 100)}%
                  </span>
                ))}
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEnlarged(false)} className="text-xs">
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
