import React, { useState } from 'react';
import {
  Bot,
  MapPin,
  UserCheck,
  Flame,
  ShieldAlert,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { useMission, formatDurationSeconds } from '../context/MissionContext';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { PageHeader } from '../components/common/PageHeader';
import { DashboardCard } from '../components/common/DashboardCard';
import { MapView } from '../components/common/MapView';
import { RobotTable } from '../components/common/RobotTable';
import { DetectionTable } from '../components/common/DetectionTable';
import { AlertCard } from '../components/common/AlertCard';
import { MissionProgress } from '../components/common/MissionProgress';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { Button } from '../components/ui/Button';

export function DashboardPage() {
  const {
    robots,
    detections,
    alerts,
    missions,
    activeMission,
    dashboardSummary,
    simulatorStatus,
    liveTickOffset,
    isBackendOnline,
    loading,
    actionLoading,
    errors,
    updateRobotStatus,
    updateDetectionStatus,
    acknowledgeAlert,
    refreshAll,
    addNotification,
  } = useMission();

  const { isCommander } = useAuth();
  const { formatArea } = useSettings();
  const [selectedRobotId, setSelectedRobotId] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshFeeds = async () => {
    setIsRefreshing(true);
    try {
      const result = await refreshAll();
      if (result?.ok) {
        addNotification('Dashboard data refreshed', 'success');
      } else {
        addNotification(
          `Refresh incomplete: ${result?.firstError?.message || 'Connection error'}`,
          'error'
        );
      }
    } catch (err) {
      addNotification(`Failed to refresh: ${err.message || 'Connection error'}`, 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  if (loading.dashboard && !dashboardSummary && missions.length === 0) {
    return (
      <div className="max-w-7xl mx-auto py-12">
        <LoadingState message="Loading dashboard..." />
      </div>
    );
  }

  if (errors.dashboard && !dashboardSummary && missions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <ErrorState
          title="Unable to connect to server"
          message={errors.dashboard.message || 'Please check that the backend service is running.'}
          status={errors.dashboard.status}
          onRetry={handleRefreshFeeds}
        />
      </div>
    );
  }

  const activeMissionName = dashboardSummary?.active_mission || activeMission?.name || 'No active mission';
  const onlineRobotsCount =
    dashboardSummary?.online_robots ??
    robots.filter((r) => r.connection_status !== 'DISCONNECTED' && r.status !== 'OFFLINE').length;
  const activeRobotsCount =
    dashboardSummary?.active_robots ??
    robots.filter((r) => r.connection_status !== 'DISCONNECTED' && r.status === 'ACTIVE').length;
  const totalRobotsCount = dashboardSummary?.total_robots ?? robots.length;

  const exploredArea = dashboardSummary?.explored_area ?? activeMission?.exploredAreaSqM ?? 0;
  const exploredPercent =
    typeof dashboardSummary?.explored_area_percent === 'number'
      ? dashboardSummary.explored_area_percent
      : activeMission?.exploredAreaPercent ?? 0;

  const victimCount =
    dashboardSummary?.victim_count ??
    detections.filter((d) => (d.type === 'Victim' || d.detection_type === 'PERSON') && d.status !== 'DISMISSED').length;
  const hazardCount =
    dashboardSummary?.hazard_count ??
    detections.filter(
      (d) =>
        d.type !== 'Victim' &&
        d.detection_type !== 'PERSON' &&
        d.type !== 'Emergency Exit' &&
        d.detection_type !== 'EMERGENCY_EXIT' &&
        d.status !== 'DISMISSED'
    ).length;
  const activeAlertsCount = dashboardSummary?.active_alerts ?? alerts.filter((a) => !a.acknowledged).length;

  const isMissionActive =
    (dashboardSummary?.active_mission_status || activeMission?.status) === 'ACTIVE';
  const baseSummarySeconds =
    typeof dashboardSummary?.mission_duration === 'number'
      ? dashboardSummary.mission_duration + (isMissionActive ? liveTickOffset : 0)
      : null;
  const missionDuration =
    baseSummarySeconds !== null
      ? formatDurationSeconds(baseSummarySeconds)
      : activeMission?.duration || '00:00:00';

  const progressMission = activeMission
    ? {
        ...activeMission,
        duration: missionDuration,
        exploredAreaSqM: exploredArea,
        exploredAreaPercent: exploredPercent,
        targetAreaSqM:
          typeof dashboardSummary?.target_area === 'number' && dashboardSummary.target_area > 0
            ? dashboardSummary.target_area
            : activeMission.targetAreaSqM,
      }
    : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Dashboard"
        subtitle={activeMissionName}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefreshFeeds}
            disabled={isRefreshing || loading.dashboard}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || loading.dashboard ? 'animate-spin text-cyan-500' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        }
      />

      {!isBackendOnline && (
        <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>Connection interrupted. Showing last synced data.</span>
          </div>
          <Button variant="outline" size="sm" onClick={handleRefreshFeeds} className="text-xs shrink-0">
            Retry
          </Button>
        </div>
      )}

      {(!activeMission || activeMission.status !== 'ACTIVE') && (
        <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            {activeMission
              ? `Mission "${activeMission.name}" is ${activeMission.status}. Start a mission in Missions to deploy robots.`
              : 'No active mission. Create or start a mission in Missions.'}
          </span>
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard
          title="Robots Online"
          value={`${onlineRobotsCount} / ${totalRobotsCount}`}
          subtitle={`${activeRobotsCount} active`}
          icon={Bot}
        />
        <DashboardCard
          title="Area Explored"
          value={formatArea(exploredArea)}
          subtitle={`${exploredPercent}% of target area`}
          icon={MapPin}
        />
        <DashboardCard
          title="Victims Detected"
          value={victimCount}
          subtitle="Pending & confirmed"
          icon={UserCheck}
        />
        <DashboardCard
          title="Hazards"
          value={hazardCount}
          subtitle={`${activeAlertsCount} unread alerts`}
          icon={Flame}
        />
      </div>

      {/* Live Map */}
      <MapView
        robots={robots}
        detections={detections}
        simulatorStatus={simulatorStatus}
        selectedRobotId={selectedRobotId}
        onSelectRobot={(id) => setSelectedRobotId(id)}
        onConfirmDetection={(id) => updateDetectionStatus(id, 'CONFIRMED')}
        onDismissDetection={(id) => updateDetectionStatus(id, 'DISMISSED')}
        onActionRobot={isCommander ? updateRobotStatus : null}
      />

      {/* Mission Progress & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <MissionProgress mission={progressMission} />
        </div>

        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent Alerts
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activeAlertsCount} unread
            </span>
          </div>

          <div className="space-y-2.5">
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No active alerts.
              </p>
            ) : (
              alerts.slice(0, 4).map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  isLoading={actionLoading[`alert_${alert.id}`]}
                  onAcknowledge={isCommander ? acknowledgeAlert : null}
                />
              ))
            )}
          </div>
        </div>
      </div>

      {/* Robots Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-cyan-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Robots
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select a row to locate on map
          </span>
        </div>
        <RobotTable
          robots={robots}
          onSelectRobot={(id) => setSelectedRobotId(id)}
          onAction={isCommander ? updateRobotStatus : null}
        />
      </div>

      {/* Recent Detections */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-500" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Detections
          </h3>
        </div>
        <DetectionTable
          detections={detections.slice(0, 6)}
          actionLoading={actionLoading}
          onConfirm={(id) => updateDetectionStatus(id, 'CONFIRMED')}
          onDismiss={(id) => updateDetectionStatus(id, 'DISMISSED')}
        />
      </div>
    </div>
  );
}
