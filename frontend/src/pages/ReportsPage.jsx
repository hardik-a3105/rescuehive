import React, { useState, useMemo } from 'react';
import {
  FileText,
  AlertTriangle,
  Printer,
  CheckCircle2,
  Flame,
  Filter,
  RefreshCw,
} from 'lucide-react';
import { useMission } from '../context/MissionContext';
import { useSettings } from '../context/SettingsContext';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { StatusBadge } from '../components/common/StatusBadge';
import { Button } from '../components/ui/Button';

export function ReportsPage() {
  const { missions, detections, loading, errors, fetchMissions, fetchDetections, fetchRobots } = useMission();
  const { formatArea } = useSettings();

  const [selectedMissionId, setSelectedMissionId] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState(null);

  const filteredMissions = useMemo(() => {
    return missions.filter((m) => {
      if (selectedMissionId !== 'ALL' && m.id !== selectedMissionId) return false;
      if (selectedStatus !== 'ALL' && m.status !== selectedStatus) return false;
      return true;
    });
  }, [missions, selectedMissionId, selectedStatus]);

  const currentReportMission = useMemo(() => {
    if (filteredMissions.length === 0) return null;
    if (selectedMissionId !== 'ALL') {
      return filteredMissions.find((m) => m.id === selectedMissionId) || null;
    }
    return filteredMissions[0];
  }, [filteredMissions, selectedMissionId]);

  const missionDetections = useMemo(() => {
    if (!currentReportMission) return [];
    return detections.filter(
      (d) => d.mission_id === currentReportMission.id || d.missionId === currentReportMission.id
    );
  }, [detections, currentReportMission]);

  const victims = useMemo(() => {
    return missionDetections.filter(
      (d) => (d.detection_type === 'PERSON' || d.type === 'Victim') && d.status !== 'DISMISSED'
    );
  }, [missionDetections]);

  const hazards = useMemo(() => {
    return missionDetections.filter(
      (d) =>
        d.detection_type !== 'PERSON' &&
        d.type !== 'Victim' &&
        d.detection_type !== 'EMERGENCY_EXIT' &&
        d.type !== 'Emergency Exit' &&
        d.status !== 'DISMISSED'
    );
  }, [missionDetections]);

  const emergencyExits = useMemo(() => {
    return missionDetections.filter(
      (d) => (d.detection_type === 'EMERGENCY_EXIT' || d.type === 'Emergency Exit') && d.status !== 'DISMISSED'
    );
  }, [missionDetections]);

  const handleSyncReport = async () => {
    setIsSyncing(true);
    setSyncNotice(null);
    try {
      await Promise.all([fetchMissions(), fetchDetections(), fetchRobots()]);
      setSyncNotice({
        type: 'success',
        message: 'Report data refreshed.',
      });
      setTimeout(() => setSyncNotice(null), 4000);
    } catch (err) {
      setSyncNotice({
        type: 'error',
        message: err.message || 'Failed to refresh report data.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  if (loading.missions && missions.length === 0) {
    return (
      <div className="max-w-5xl mx-auto py-12">
        <LoadingState message="Loading reports..." />
      </div>
    );
  }

  if (errors.missions && missions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <ErrorState
          title="Unable to load reports"
          message={errors.missions.message || 'Could not retrieve mission data.'}
          status={errors.missions.status}
          onRetry={fetchMissions}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="no-print space-y-5">
        <PageHeader
          title="Reports"
          subtitle="Mission summaries, victim findings, hazards, and mapped exits"
          action={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncReport}
                disabled={isSyncing}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Refreshing...' : 'Refresh'}
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => window.print()}
                disabled={!currentReportMission}
                className="gap-1.5 text-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / PDF
              </Button>
            </div>
          }
        />

        {syncNotice && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              syncNotice.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-500'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncNotice.message}</span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-3 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
              <Filter className="w-4 h-4 text-cyan-500" />
              <span>Select Mission</span>
            </div>
            <button
              onClick={() => {
                setSelectedMissionId('ALL');
                setSelectedStatus('ALL');
              }}
              className="text-xs text-slate-400 hover:text-cyan-500 transition-colors"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-slate-500 dark:text-slate-400 block mb-1">Mission</label>
              <select
                value={selectedMissionId}
                onChange={(e) => setSelectedMissionId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                <option value="ALL">Latest Matching Mission ({missions.length})</option>
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-500 dark:text-slate-400 block mb-1">Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="PAUSED">PAUSED</option>
                <option value="PLANNED">PLANNED</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="ABORTED">ABORTED</option>
              </select>
            </div>
          </div>
        </div>

        {/* Concise Human Verification Reminder */}
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-800 dark:text-amber-300 flex items-center gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            AI detections are advisory only. Verify structural safety and findings before deploying rescue personnel.
          </span>
        </div>
      </div>

      {!currentReportMission ? (
        <EmptyState
          icon={FileText}
          title="No Matching Mission"
          description="No missions match your current filters."
          actionText="Reset Filters"
          onAction={() => {
            setSelectedMissionId('ALL');
            setSelectedStatus('ALL');
          }}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-8 shadow-sm space-y-8 print:border-none print:shadow-none print:p-0">
          {/* Document Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-200 dark:border-slate-800 gap-4">
            <div>
              <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide">
                Mission Report
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {currentReportMission.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-500">
                <StatusBadge status={currentReportMission.status} />
                <span>•</span>
                <span>Robots: {currentReportMission.assignedRobotsText || 'None assigned'}</span>
              </div>
            </div>

            <div className="text-left sm:text-right text-xs text-slate-500">
              <div>{new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</div>
            </div>
          </div>

          {/* 1. Summary */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Summary
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Area Explored</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block tabular-nums">
                  {formatArea(currentReportMission.exploredAreaSqM ?? 0)}
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {currentReportMission.exploredAreaPercent ?? 0}% of {formatArea(currentReportMission.targetAreaSqM ?? 100)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Duration</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block tabular-nums">
                  {currentReportMission.duration || '00:00:00'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Victims</span>
                <span className="text-lg font-bold text-rose-500 mt-1 block tabular-nums">
                  {victims.length}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block">Hazards</span>
                <span className="text-lg font-bold text-amber-500 mt-1 block tabular-nums">
                  {hazards.length}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Victims */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Victim Detections
            </h3>

            {victims.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-xs text-slate-500">
                No victim detections recorded for this mission.
              </div>
            ) : (
              <div className="space-y-2.5">
                {victims.map((v, idx) => (
                  <div
                    key={v.id}
                    className="p-4 rounded-xl border border-rose-500/25 bg-rose-500/5 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          Victim #{idx + 1}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <span className="text-slate-500 dark:text-slate-400">
                        {v.location?.sector || 'Location unavailable'}
                      </span>
                    </div>

                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {v.description || `${v.type} (${Math.round((v.confidence ?? 0) * 100)}% confidence)`}
                    </div>

                    {v.evidence && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Evidence: {v.evidence}
                      </p>
                    )}

                    <div className="text-xs text-slate-500 flex items-center justify-between">
                      <span>Source: {v.robotName}</span>
                      <span className="tabular-nums">Confidence: {Math.round((v.confidence ?? 0) * 100)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Hazards */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Hazards
            </h3>

            {hazards.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-xs text-slate-500">
                No hazards recorded for this mission.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {hazards.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5" />
                        {h.type}
                      </span>
                      <StatusBadge status={h.status} />
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">
                      {h.description || h.details}
                    </p>
                    <div className="text-[11px] text-slate-500">
                      {h.location?.sector || 'Location unavailable'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Emergency Exits */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Mapped Exits & Safety Notes
            </h3>

            {emergencyExits.length === 0 && hazards.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs text-slate-500">
                No emergency exits or hazard clearance notes recorded yet.
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-2.5 text-xs">
                {emergencyExits.length > 0 ? (
                  <div className="space-y-1">
                    <div className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{emergencyExits.length} Emergency Exit(s) Mapped</span>
                    </div>
                    <ul className="list-disc list-inside text-slate-700 dark:text-slate-300 space-y-1 pl-1">
                      {emergencyExits.map((ex) => (
                        <li key={ex.id}>
                          {ex.location?.sector || 'Location unavailable'} — {ex.status} ({Math.round((ex.confidence ?? 0) * 100)}%)
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-slate-500">No emergency exits mapped for this mission.</p>
                )}

                {hazards.length > 0 && (
                  <p className="text-amber-600 dark:text-amber-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                    Maintain clearance around {hazards.length} flagged hazard(s) ({hazards.map((h) => h.type).join(', ')}) until cleared on site.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Sign-off Block */}
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Incident Commander Approval
              </span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Verify hazards and exit clearance prior to team entry.
              </p>
            </div>
            <div className="border-b border-dashed border-slate-400 w-52 text-right pb-1">
              Signature
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
