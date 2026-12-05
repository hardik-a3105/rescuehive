import React, { useState } from 'react';
import {
  Compass,
  Play,
  Pause,
  Square,
  Plus,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Circle,
  Lock,
  Trash2,
} from 'lucide-react';
import { useMission } from '../context/MissionContext';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Modal } from '../components/common/Modal';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { Button } from '../components/ui/Button';

export function MissionsPage() {
  const {
    missions,
    activeMissionId,
    updateMissionStatus,
    deleteMission,
    createMission,
    fetchMissions,
    loading,
    actionLoading,
    errors,
  } = useMission();

  const { isCommander } = useAuth();
  const { formatArea } = useSettings();

  const [selectedMissionId, setSelectedMissionId] = useState(null);
  const [showStopDialog, setShowStopDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newMissionName, setNewMissionName] = useState('');
  const [newMissionDesc, setNewMissionDesc] = useState('');
  const [newMissionTargetArea, setNewMissionTargetArea] = useState('100');
  const [createError, setCreateError] = useState(null);

  const selectedMission =
    missions.find((m) => m.id === selectedMissionId) ||
    missions.find((m) => m.id === activeMissionId) ||
    missions[0] ||
    null;

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);
    const parsedTarget = parseFloat(newMissionTargetArea);
    if (Number.isNaN(parsedTarget) || parsedTarget <= 0) {
      setCreateError('Target area must be a positive number.');
      return;
    }
    try {
      const created = await createMission({
        name: newMissionName.trim(),
        description: newMissionDesc.trim(),
        target_area: parsedTarget,
      });
      if (created?.id) setSelectedMissionId(created.id);
      setShowCreateModal(false);
      setNewMissionName('');
      setNewMissionDesc('');
      setNewMissionTargetArea('100');
    } catch (err) {
      setCreateError(err.message || 'Failed to create mission.');
    }
  };

  if (loading.missions && missions.length === 0) {
    return (
      <div className="max-w-7xl mx-auto py-12">
        <LoadingState message="Loading missions..." />
      </div>
    );
  }

  if (errors.missions && missions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <ErrorState
          title="Unable to load missions"
          message={errors.missions.message || 'Could not retrieve missions.'}
          status={errors.missions.status}
          onRetry={fetchMissions}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Missions"
        subtitle="Create, start, pause, and review rescue missions"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchMissions}
              disabled={loading.missions}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading.missions ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            {isCommander && (
              <Button
                variant="default"
                size="sm"
                onClick={() => setShowCreateModal(true)}
                className="gap-1.5 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                New Mission
              </Button>
            )}
          </div>
        }
      />

      {missions.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No Missions Found"
          description="Create a mission to coordinate robots and track exploration progress."
          actionText={isCommander ? 'Create Mission' : null}
          onAction={isCommander ? () => setShowCreateModal(true) : null}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Mission List */}
          <div className="lg:col-span-1 space-y-2.5">
            {missions.map((mission) => {
              const isSelected = selectedMission?.id === mission.id;
              return (
                <div
                  key={mission.id}
                  onClick={() => setSelectedMissionId(mission.id)}
                  className={`p-4 rounded-xl border text-xs cursor-pointer transition-all ${
                    isSelected
                      ? 'border-cyan-500 bg-cyan-500/5 dark:bg-cyan-500/10 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800/80 mb-2">
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {mission.name}
                    </h4>
                    <StatusBadge status={mission.status} />
                  </div>

                  <div className="space-y-1 text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-between">
                      <span>Robots</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
                        {mission.assignedRobotsText || 'None assigned'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Duration</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                        {mission.duration}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Explored</span>
                      <span className="font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {formatArea(mission.exploredAreaSqM)} ({mission.exploredAreaPercent}%)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mission Details Panel */}
          {selectedMission && (
            <div className="lg:col-span-2">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-6">
                {/* Header & Controls */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                        {selectedMission.name}
                      </h2>
                      <StatusBadge status={selectedMission.status} />
                    </div>
                    {selectedMission.description && (
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                        {selectedMission.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    {selectedMission.status === 'PLANNED' && (
                      <Button
                        variant="default"
                        size="sm"
                        disabled={!isCommander || actionLoading[`mission_${selectedMission.id}_ACTIVE`]}
                        onClick={() => updateMissionStatus(selectedMission.id, 'ACTIVE')}
                        className="gap-1.5 text-xs"
                      >
                        {actionLoading[`mission_${selectedMission.id}_ACTIVE`] ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        Start
                      </Button>
                    )}

                    {selectedMission.status === 'ACTIVE' && (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!isCommander || actionLoading[`mission_${selectedMission.id}_PAUSED`]}
                          onClick={() => updateMissionStatus(selectedMission.id, 'PAUSED')}
                          className="gap-1.5 text-xs"
                        >
                          {actionLoading[`mission_${selectedMission.id}_PAUSED`] ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                          Pause
                        </Button>

                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!isCommander}
                          onClick={() => setShowStopDialog(true)}
                          className="gap-1.5 text-xs"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Complete
                        </Button>
                      </>
                    )}

                    {selectedMission.status === 'PAUSED' && (
                      <>
                        <Button
                          variant="default"
                          size="sm"
                          disabled={!isCommander || actionLoading[`mission_${selectedMission.id}_RESUMED`]}
                          onClick={() => updateMissionStatus(selectedMission.id, 'RESUMED')}
                          className="gap-1.5 text-xs"
                        >
                          {actionLoading[`mission_${selectedMission.id}_RESUMED`] ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          Resume
                        </Button>

                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!isCommander}
                          onClick={() => setShowStopDialog(true)}
                          className="gap-1.5 text-xs"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Complete
                        </Button>
                      </>
                    )}

                    {isCommander && selectedMission.status !== 'ACTIVE' && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!!actionLoading[`delete_mission_${selectedMission.id}`]}
                        onClick={() => setShowDeleteDialog(true)}
                        className="gap-1.5 text-xs text-rose-500 hover:text-rose-400 border-rose-500/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </Button>
                    )}
                  </div>
                </div>

                {!isCommander && (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Only Incident Commanders and Admins can start, pause, or delete missions.</span>
                  </div>
                )}

                {/* Key Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 block">Duration</span>
                    <span className="text-base font-semibold text-slate-900 dark:text-white mt-1 block tabular-nums">
                      {selectedMission.duration}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 block">Area Explored</span>
                    <span className="text-base font-semibold text-cyan-600 dark:text-cyan-400 mt-1 block tabular-nums">
                      {formatArea(selectedMission.exploredAreaSqM)} ({selectedMission.exploredAreaPercent}%)
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 block">Assigned Robots</span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5 block truncate" title={selectedMission.assignedRobotsText}>
                      {selectedMission.assignedRobotsText || 'None assigned'}
                    </span>
                  </div>
                </div>

                {/* Progress Checklist */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <h4 className="font-semibold text-slate-800 dark:text-slate-200">
                      Mission Milestones
                    </h4>
                    <span className="text-cyan-600 dark:text-cyan-400 font-medium">
                      {selectedMission.completedObjectivesText}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {selectedMission.objectives?.map((obj, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-xs ${
                          obj.completed
                            ? 'border-emerald-500/30 bg-emerald-500/5 text-slate-800 dark:text-slate-200'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          {obj.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className={obj.completed ? 'font-medium' : ''}>
                            {obj.text}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Complete Mission Confirm Dialog */}
      {selectedMission && (
        <ConfirmDialog
          isOpen={showStopDialog}
          onClose={() => setShowStopDialog(false)}
          onConfirm={() => {
            updateMissionStatus(selectedMission.id, 'COMPLETED');
            setShowStopDialog(false);
          }}
          title="Complete Mission"
          description={`Mark "${selectedMission.name}" as completed and return assigned robots to idle?`}
          confirmText="Complete Mission"
          variant="danger"
        />
      )}

      {/* Delete Mission Confirm Dialog */}
      {selectedMission && (
        <ConfirmDialog
          isOpen={showDeleteDialog}
          onClose={() => setShowDeleteDialog(false)}
          onConfirm={async () => {
            await deleteMission(selectedMission.id);
            setShowDeleteDialog(false);
            setSelectedMissionId(null);
          }}
          title="Delete Mission"
          description={`Permanently delete "${selectedMission.name}"? Assigned robots and detections will be unlinked.`}
          confirmText="Delete"
          variant="danger"
        />
      )}

      {/* Create Mission Modal */}
      {showCreateModal && (
        <Modal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title="New Mission"
          subtitle="Create a search and rescue mission"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
            {createError && (
              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs">
                {createError}
              </div>
            )}

            <div>
              <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1">Mission Name</label>
              <input
                type="text"
                placeholder="e.g. North Wing Search"
                value={newMissionName}
                onChange={(e) => setNewMissionName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                required
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1">Description</label>
              <textarea
                rows={3}
                placeholder="Search priorities or area notes..."
                value={newMissionDesc}
                onChange={(e) => setNewMissionDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1">Target Area (m²)</label>
              <input
                type="number"
                min="1"
                step="1"
                value={newMissionTargetArea}
                onChange={(e) => setNewMissionTargetArea(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <Button
                variant="secondary"
                size="md"
                type="button"
                onClick={() => setShowCreateModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="default"
                size="md"
                type="submit"
                disabled={actionLoading.create_mission || !newMissionName.trim()}
              >
                {actionLoading.create_mission ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Creating...
                  </span>
                ) : (
                  'Create Mission'
                )}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
