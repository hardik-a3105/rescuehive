import React, { useState, useMemo } from 'react';
import { Crosshair, Filter, Search, RefreshCw } from 'lucide-react';
import { useMission } from '../context/MissionContext';
import { PageHeader } from '../components/common/PageHeader';
import { DetectionTable } from '../components/common/DetectionTable';
import { ImageAnalysisSection } from '../components/common/ImageAnalysisSection';
import { LiveDetectionFeed } from '../components/common/LiveDetectionFeed';
import { EmptyState } from '../components/common/EmptyState';
import { LoadingState } from '../components/common/LoadingState';
import { ErrorState } from '../components/common/ErrorState';
import { Button } from '../components/ui/Button';

export function DetectionsPage() {
  const {
    detections,
    robots,
    missions,
    simulatorStatus,
    loading,
    actionLoading,
    errors,
    updateDetectionStatus,
    fetchDetections,
    fetchDashboard,
    triggerSimulatorSync,
  } = useMission();

  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedRobot, setSelectedRobot] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const typesList = ['ALL', 'Victim', 'Fire', 'Gas Cylinder', 'Debris', 'Emergency Exit', 'Helmet', 'Backpack'];
  const statusesList = ['ALL', 'PENDING', 'CONFIRMED', 'DISMISSED'];

  const filteredDetections = useMemo(() => {
    return detections.filter((det) => {
      if (selectedType !== 'ALL' && det.type !== selectedType && det.detection_type !== selectedType) return false;
      if (selectedRobot !== 'ALL' && det.robotId !== selectedRobot && det.robot_id !== selectedRobot) return false;
      if (selectedStatus !== 'ALL' && det.status !== selectedStatus) return false;
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchSector = det.location?.sector?.toLowerCase().includes(query);
        const matchDetails = det.details?.toLowerCase().includes(query);
        if (!matchSector && !matchDetails) return false;
      }
      return true;
    });
  }, [detections, selectedType, selectedRobot, selectedStatus, searchQuery]);

  if (loading.detections && detections.length === 0) {
    return (
      <div className="max-w-7xl mx-auto py-12">
        <LoadingState message="Loading detections..." />
      </div>
    );
  }

  if (errors.detections && detections.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <ErrorState
          title="Unable to load detections"
          message={errors.detections.message || 'Could not retrieve detections.'}
          status={errors.detections.status}
          onRetry={fetchDetections}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Detections"
        subtitle="Review and verify AI and robot detections"
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={fetchDetections}
            disabled={loading.detections}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading.detections ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      <LiveDetectionFeed
        simulatorStatus={simulatorStatus}
        onSync={triggerSimulatorSync}
        syncing={!!actionLoading?.sim_sync}
      />

      <ImageAnalysisSection
        missions={missions}
        onAnalysisSuccess={async () => {
          await Promise.all([fetchDetections(), fetchDashboard()]);
        }}
      />

      {/* Filter Bar */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-3 text-xs">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
            <Filter className="w-4 h-4 text-cyan-500" />
            <span>Filter Detections</span>
          </div>
          <button
            onClick={() => {
              setSelectedType('ALL');
              setSelectedRobot('ALL');
              setSelectedStatus('ALL');
              setSearchQuery('');
            }}
            className="text-xs text-slate-400 hover:text-cyan-500 transition-colors"
          >
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search description or location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
          >
            {typesList.map((t) => (
              <option key={t} value={t}>
                Type: {t === 'ALL' ? 'All' : t}
              </option>
            ))}
          </select>

          <select
            value={selectedRobot}
            onChange={(e) => setSelectedRobot(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">Robot: All</option>
            {robots.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-cyan-500"
          >
            {statusesList.map((s) => (
              <option key={s} value={s}>
                Status: {s === 'ALL' ? 'All' : s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredDetections.length > 0 ? (
        <DetectionTable
          detections={filteredDetections}
          actionLoading={actionLoading}
          onConfirm={(id) => updateDetectionStatus(id, 'CONFIRMED')}
          onDismiss={(id) => updateDetectionStatus(id, 'DISMISSED')}
        />
      ) : (
        <EmptyState
          icon={Crosshair}
          title="No Detections Found"
          description={
            detections.length === 0
              ? 'No detections recorded yet.'
              : 'No detections match your current filters.'
          }
          actionText={detections.length > 0 ? 'Reset Filters' : 'Refresh'}
          onAction={() => {
            if (detections.length > 0) {
              setSelectedType('ALL');
              setSelectedRobot('ALL');
              setSelectedStatus('ALL');
              setSearchQuery('');
            } else {
              fetchDetections();
            }
          }}
        />
      )}
    </div>
  );
}
