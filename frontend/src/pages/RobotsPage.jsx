import React, { useState } from 'react';
import {
  Bot,
  RotateCcw,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { useMission } from '../context/MissionContext';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import * as robotApi from '../services/api/robotApi';
import { PageHeader } from '../components/common/PageHeader';
import { RobotCard } from '../components/common/RobotCard';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { Button } from '../components/ui/Button';

export function RobotsPage() {
  const {
    robots,
    missions,
    loading,
    errors,
    updateRobotStatus,
    fetchRobots,
    actionLoading,
    addNotification,
  } = useMission();
  const { isCommander } = useAuth();
  const { formatArea, formatSpeed, formatTemperature } = useSettings();

  const [retaskRobot, setRetaskRobot] = useState(null);
  const [selectedTaskPreset, setSelectedTaskPreset] = useState('');
  const [customTask, setCustomTask] = useState('');
  const [retaskMissionId, setRetaskMissionId] = useState('');
  const [retaskError, setRetaskError] = useState(null);
  const [recallingAll, setRecallingAll] = useState(false);

  const [inspectRobot, setInspectRobot] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const taskPresets = [
    'Thermal scanning in target search area',
    '3D mapping and structural survey',
    'Acoustic survivor detection sweep',
    'Gas and hazard perimeter monitoring',
    'Clearance check for rescue access route',
  ];

  const onlineRobots = robots.filter(
    (r) => r.status !== 'OFFLINE' && r.connection_status !== 'DISCONNECTED'
  );
  const activeCount = onlineRobots.filter((r) => r.status === 'ACTIVE').length;
  const batteryList = robots.filter((r) => typeof r.battery === 'number');
  const avgBattery =
    batteryList.length > 0
      ? Math.round(batteryList.reduce((acc, r) => acc + r.battery, 0) / batteryList.length)
      : null;

  const handleInspect = async (robotId) => {
    setInspectLoading(true);
    setInspectRobot({ id: robotId, name: 'Loading...' });
    try {
      const data = await robotApi.getRobotById(robotId);
      setInspectRobot(data);
    } catch {
      const fallback = robots.find((r) => r.id === robotId);
      setInspectRobot(fallback || { id: robotId, name: 'Robot' });
    } finally {
      setInspectLoading(false);
    }
  };

  const handleRetaskSubmit = async (e) => {
    e.preventDefault();
    setRetaskError(null);
    const task = customTask.trim() || selectedTaskPreset || 'General area search';
    if (!retaskRobot) return;
    try {
      await updateRobotStatus(retaskRobot.id, 'ACTIVE', task, {
        mission_id: retaskMissionId || null,
      });
      setRetaskRobot(null);
      setCustomTask('');
      setSelectedTaskPreset('');
      setRetaskMissionId('');
    } catch (err) {
      setRetaskError(err.message || 'Failed to update assignment.');
    }
  };

  const handleRecallAll = async () => {
    if (onlineRobots.length === 0) {
      addNotification('No online robots available to recall.', 'warning');
      return;
    }
    setRecallingAll(true);
    try {
      let recalled = 0;
      for (const r of onlineRobots) {
        if (r.status !== 'RETURNING') {
          await updateRobotStatus(r.id, 'RETURNING', 'Returning to base');
          recalled += 1;
        }
      }
      if (recalled === 0) {
        addNotification('All online robots are already returning.', 'info');
      }
    } finally {
      setRecallingAll(false);
    }
  };

  if (loading.robots && robots.length === 0) {
    return (
      <div className="max-w-7xl mx-auto py-12">
        <LoadingState message="Loading robots..." />
      </div>
    );
  }

  if (errors.robots && robots.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <ErrorState
          title="Unable to load robots"
          message={errors.robots.message || 'Could not retrieve robot data.'}
          status={errors.robots.status}
          onRetry={fetchRobots}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Robots"
        subtitle="Monitor status and control deployed rescue robots"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchRobots}
              disabled={loading.robots}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading.robots ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {isCommander && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRecallAll}
                disabled={recallingAll || onlineRobots.length === 0}
                className="gap-1.5 text-xs text-amber-600 dark:text-amber-400"
              >
                {recallingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                Recall Online ({onlineRobots.length})
              </Button>
            )}
          </div>
        }
      />

      {/* Concise Summary Bar */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-xs grid grid-cols-3 gap-4 shadow-sm">
        <div>
          <span className="text-slate-400 block">Online</span>
          <span className="text-lg font-bold text-emerald-500 mt-0.5 block tabular-nums">
            {onlineRobots.length} / {robots.length}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Active</span>
          <span className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 block tabular-nums">
            {activeCount}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block">Average Battery</span>
          <span className="text-lg font-bold text-cyan-500 mt-0.5 block tabular-nums">
            {avgBattery !== null ? `${avgBattery}%` : '—'}
          </span>
        </div>
      </div>

      {/* Robot Cards */}
      {robots.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="No Robots Found"
          description="No robots are currently registered."
          actionText="Refresh"
          onAction={fetchRobots}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {robots.map((robot) => (
            <RobotCard
              key={robot.id}
              robot={robot}
              actionLoading={!!actionLoading[`robot_${robot.id}`]}
              onAction={isCommander ? updateRobotStatus : null}
              onRetask={
                isCommander
                  ? (r) => {
                      setRetaskRobot(r);
                      setRetaskError(null);
                      setSelectedTaskPreset(taskPresets[0]);
                      setCustomTask('');
                      setRetaskMissionId(r.mission_id || '');
                    }
                  : null
              }
              onInspect={(r) => handleInspect(r.id)}
            />
          ))}
        </div>
      )}

      {/* Technical Details Modal */}
      {inspectRobot && (
        <Modal
          isOpen={!!inspectRobot}
          onClose={() => setInspectRobot(null)}
          title={inspectRobot.name}
          subtitle={`ID: ${inspectRobot.robot_id || inspectRobot.id}`}
        >
          {inspectLoading ? (
            <div className="py-8 flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-cyan-500 animate-spin" />
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block mb-1">Status</span>
                  <StatusBadge status={inspectRobot.status} />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block">Battery</span>
                  <span className="text-sm font-semibold text-emerald-500 mt-1 block tabular-nums">
                    {inspectRobot.battery !== null && inspectRobot.battery !== undefined
                      ? `${Math.round(inspectRobot.battery)}%`
                      : '—'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block">Coordinates (X, Y, Z)</span>
                  <span className="text-slate-900 dark:text-slate-200 font-semibold mt-1 block tabular-nums">
                    ({inspectRobot.x?.toFixed?.(2) ?? 0}, {inspectRobot.y?.toFixed?.(2) ?? 0}, {inspectRobot.z?.toFixed?.(2) ?? 0})
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block">Connection</span>
                  <span className="text-cyan-600 dark:text-cyan-400 font-semibold mt-1 block tabular-nums">
                    {inspectRobot.connection_status || 'DISCONNECTED'}
                    {typeof inspectRobot.signal_strength === 'number' ? ` (${inspectRobot.signal_strength} dBm)` : ''}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block">Area Explored</span>
                  <span className="text-slate-900 dark:text-slate-200 font-semibold mt-1 block tabular-nums">
                    {formatArea(inspectRobot.explored_area ?? inspectRobot.exploredArea ?? 0)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400 block">Speed / Temp</span>
                  <span className="text-slate-900 dark:text-slate-200 font-semibold mt-1 block tabular-nums">
                    {typeof inspectRobot.speed === 'number' ? formatSpeed(inspectRobot.speed) : '—'} •{' '}
                    {typeof inspectRobot.temperature === 'number' ? formatTemperature(inspectRobot.temperature) : '—'}
                  </span>
                </div>

                {typeof inspectRobot.yaw === 'number' && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 block">Orientation (Yaw)</span>
                    <span className="text-slate-900 dark:text-slate-200 font-semibold mt-1 block tabular-nums">
                      {((inspectRobot.yaw * 180) / Math.PI).toFixed(1)}° ({inspectRobot.yaw.toFixed(3)} rad)
                    </span>
                  </div>
                )}

                {typeof inspectRobot.front_obstacle_m === 'number' && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 block">Front Obstacle</span>
                    <span className="text-orange-500 font-semibold mt-1 block tabular-nums">
                      {inspectRobot.front_obstacle_m.toFixed(2)} m
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-400 block mb-1">Current Task</span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {inspectRobot.current_task || 'No active task.'}
                </p>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
                <Button variant="secondary" size="sm" onClick={() => setInspectRobot(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Assign Task Modal */}
      {retaskRobot && (
        <Modal
          isOpen={!!retaskRobot}
          onClose={() => setRetaskRobot(null)}
          title={`Assign ${retaskRobot.name}`}
          subtitle="Select a mission and search task"
        >
          <form onSubmit={handleRetaskSubmit} className="space-y-4">
            {retaskError && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-500 text-xs">
                {retaskError}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
                Mission
              </label>
              <select
                value={retaskMissionId}
                onChange={(e) => setRetaskMissionId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
              >
                <option value="">Unassigned</option>
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-2">
                Task Presets
              </label>
              <div className="space-y-1.5">
                {taskPresets.map((preset, idx) => (
                  <label
                    key={idx}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      selectedTaskPreset === preset
                        ? 'border-cyan-500 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-medium'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="preset"
                      checked={selectedTaskPreset === preset}
                      onChange={() => {
                        setSelectedTaskPreset(preset);
                        setCustomTask('');
                      }}
                      className="mt-0.5 accent-cyan-500"
                    />
                    <span>{preset}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
                Or Custom Task
              </label>
              <input
                type="text"
                placeholder="Enter task instructions..."
                value={customTask}
                onChange={(e) => {
                  setCustomTask(e.target.value);
                  setSelectedTaskPreset('');
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <Button variant="secondary" size="md" type="button" onClick={() => setRetaskRobot(null)}>
                Cancel
              </Button>
              <Button
                variant="default"
                size="md"
                type="submit"
                disabled={actionLoading[`robot_${retaskRobot.id}`]}
              >
                {actionLoading[`robot_${retaskRobot.id}`] ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </span>
                ) : (
                  'Assign Task'
                )}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
