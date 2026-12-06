import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import * as missionApi from '../services/api/missionApi.js';
import * as robotApi from '../services/api/robotApi.js';
import * as detectionApi from '../services/api/detectionApi.js';
import * as alertApiService from '../services/api/alertApi.js';
import * as simulatorApi from '../services/api/simulatorApi.js';
import { getDashboardSummary } from '../services/api/dashboardApi.js';
import { useAuth } from './AuthContext';
import { useSettings } from './SettingsContext';

const MissionContext = createContext();

export function formatDurationSeconds(seconds) {
  if (typeof seconds !== 'number' || Number.isNaN(seconds) || seconds < 0) {
    return '00:00:00';
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ─── Normalizers ─────────────────────────────────────────────────────────────
function normalizeRobot(r, idx = 0) {
  const isUAV =
    r.robot_type === 'UAV' ||
    (r.name && r.name.toLowerCase().includes('uav')) ||
    (r.robot_id && r.robot_id.toLowerCase().includes('uav')) ||
    (r.name && r.name.toLowerCase().includes('hawk'));

  const posX = typeof r.x === 'number' ? r.x : 0;
  const posY = typeof r.y === 'number' ? r.y : 0;
  const posZ = typeof r.z === 'number' ? r.z : 0;

  const connStatus = r.connection_status || (r.status === 'OFFLINE' ? 'DISCONNECTED' : 'CONNECTED');
  const isOffline = r.status === 'OFFLINE' || connStatus === 'DISCONNECTED';

  return {
    ...r,
    id: r.id,
    robot_id: r.robot_id || `ROBOT-${idx + 1}`,
    name: r.name || `Robot ${r.robot_id || idx + 1}`,
    callsign: r.robot_id || r.name,
    type: isUAV ? 'Aerial Drone (UAV)' : 'Ground Rover (UGV)',
    robot_type: r.robot_type || (isUAV ? 'UAV' : 'UGV'),
    status: r.status || (isOffline ? 'OFFLINE' : 'IDLE'),
    battery: typeof r.battery === 'number' ? Math.round(r.battery) : null,
    connection_status: connStatus,
    connection: isOffline ? 'Offline' : connStatus === 'WEAK' ? 'Weak' : 'Nominal',
    signalStrength: isOffline ? null : (typeof r.signal_strength === 'number' ? r.signal_strength : null),
    x: posX,
    y: posY,
    z: posZ,
    position: {
      x: Number(posX.toFixed(1)),
      y: Number(posY.toFixed(1)),
      z: Number(posZ.toFixed(1)),
    },
    currentTask: r.current_task || (isOffline ? 'Offline / Disconnected' : 'Standby — awaiting task'),
    current_task: r.current_task || (isOffline ? 'Offline / Disconnected' : 'Standby — awaiting task'),
    exploredArea: typeof r.explored_area === 'number' ? r.explored_area : 0,
    speed: isOffline ? 0 : (typeof r.speed === 'number' ? r.speed : null),
    temperature: typeof r.temperature === 'number' ? r.temperature : null,
    isOffline,
  };
}

function normalizeDetection(d, robotMap = {}, missionMap = {}) {
  const robot = robotMap[d.robot_id];
  const mission = missionMap[d.mission_id];
  const typeMap = {
    PERSON: 'Victim',
    FIRE: 'Fire',
    GAS_CYLINDER: 'Gas Cylinder',
    EMERGENCY_EXIT: 'Emergency Exit',
    DEBRIS: 'Debris',
    HELMET: 'Helmet',
    BACKPACK: 'Backpack',
  };

  const isVisionLLM = d.analysis_source === 'OLLAMA_VISION_LLM';
  const isGazeboYolo = d.analysis_source === 'GAZEBO_YOLO';
  const posX = typeof d.x === 'number' ? d.x : null;
  const posY = typeof d.y === 'number' ? d.y : null;
  const hasCoordinates = posX !== null && posY !== null;
  const typeName = typeMap[d.detection_type] || d.detection_type || 'Object';

  let resolvedImageUrl = d.image_path || null;
  if (resolvedImageUrl && resolvedImageUrl.startsWith('/uploads')) {
    const apiBase = import.meta.env.VITE_API_BASE_URL
      ? import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')
      : 'http://localhost:8000';
    resolvedImageUrl = `${apiBase}${resolvedImageUrl}`;
  }

  const locationSector = d.location_description
    ? d.location_description
    : hasCoordinates
    ? `Zone (${posX.toFixed(1)}m, ${posY.toFixed(1)}m)`
    : isVisionLLM
    ? 'Image Upload'
    : 'Location Unavailable';

  const sourceName = isVisionLLM
    ? 'AI Vision'
    : isGazeboYolo
    ? robot?.name || 'Gazebo YOLO'
    : robot?.name || (d.robot_id ? `Robot ${String(d.robot_id).slice(0, 8)}` : 'Robot Telemetry');

  const conf = typeof d.confidence === 'number' ? d.confidence : 0;
  const detailsText = d.description
    ? `${d.description}${d.evidence ? ` • Evidence: ${d.evidence}` : ''}`
    : `${typeName} detected (${Math.round(conf * 100)}% confidence).`;

  return {
    ...d,
    id: d.id,
    type: typeName,
    detection_type: d.detection_type,
    confidence: conf,
    status: d.status || 'PENDING',
    robotId: d.robot_id,
    robotName: sourceName,
    missionId: d.mission_id,
    missionName: mission?.name || null,
    analysis_source: d.analysis_source || 'ROBOT_TELEMETRY',
    model_name: d.model_name,
    review_priority: d.review_priority || 'MEDIUM',
    evidence: d.evidence,
    description: d.description,
    location_description: d.location_description,
    x: posX,
    y: posY,
    z: typeof d.z === 'number' ? d.z : null,
    hasCoordinates,
    location: {
      x: posX !== null ? Number(posX.toFixed(1)) : null,
      y: posY !== null ? Number(posY.toFixed(1)) : null,
      sector: locationSector,
    },
    imageUrl: resolvedImageUrl,
    sensor: isVisionLLM
      ? `AI Vision (${d.model_name || 'gemma3:4b'})`
      : isGazeboYolo
      ? 'Gazebo Camera (YOLO)'
      : 'Robot Sensor',
    details: detailsText,
    rawTimestamp: d.timestamp || null,
    timestamp: d.timestamp ? new Date(d.timestamp).toLocaleTimeString() : 'Unknown',
  };
}

function normalizeAlert(a, robotMap = {}, missionMap = {}) {
  const robot = robotMap[a.robot_id];
  const mission = missionMap[a.mission_id];
  const sectorLabel =
    robot && typeof robot.x === 'number' && typeof robot.y === 'number'
      ? `${mission?.name || 'Mission'} (${robot.x.toFixed(1)}m, ${robot.y.toFixed(1)}m)`
      : mission?.name || null;

  return {
    ...a,
    id: a.id,
    title: a.title || 'Alert',
    description: a.message || a.title || '',
    message: a.message || a.title,
    severity: a.severity || 'LOW',
    status: a.status || 'ACTIVE',
    acknowledged: a.status === 'ACKNOWLEDGED' || a.status === 'RESOLVED',
    robotName: robot?.name || 'System',
    sector: sectorLabel,
    timestamp: a.created_at ? new Date(a.created_at).toLocaleTimeString() : 'Unknown',
  };
}

function normalizeMission(m, robotsList = []) {
  const durationSec = typeof m.duration === 'number' ? m.duration : 0;
  const exploredArea = typeof m.explored_area === 'number' ? m.explored_area : 0;
  const targetArea = typeof m.target_area === 'number' && m.target_area > 0 ? m.target_area : 100;
  const exploredAreaPercent =
    typeof m.explored_area_percent === 'number'
      ? m.explored_area_percent
      : targetArea > 0
      ? Math.min(100, Math.round((exploredArea / targetArea) * 1000) / 10)
      : 0;

  const assignedRobots =
    Array.isArray(m.assigned_robots) && m.assigned_robots.length > 0
      ? m.assigned_robots
      : robotsList.filter((r) => r.mission_id === m.id);

  const isCompleted = m.status === 'COMPLETED';
  const isStarted = ['ACTIVE', 'PAUSED', 'COMPLETED'].includes(m.status);

  const objectives = [
    { text: 'Assign robots to mission', completed: assignedRobots.length > 0 },
    { text: 'Start search & rescue mission', completed: isStarted },
    { text: 'Record area exploration data', completed: exploredArea > 0 || isCompleted },
    { text: 'Complete mission', completed: isCompleted },
  ];

  const completedCount = objectives.filter((o) => o.completed).length;

  return {
    ...m,
    id: m.id,
    name: m.name || 'Untitled Mission',
    code: `MSN-${String(m.id).slice(0, 6).toUpperCase()}`,
    type: 'Search & Rescue Operation',
    status: m.status || 'PLANNED',
    duration: formatDurationSeconds(durationSec),
    durationSec,
    exploredAreaSqM: Number(exploredArea.toFixed(1)),
    targetAreaSqM: Number(targetArea.toFixed(1)),
    exploredAreaPercent,
    startDate: m.started_at
      ? new Date(m.started_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : m.created_at
      ? new Date(m.created_at).toLocaleDateString()
      : 'Pending',
    robotCount: assignedRobots.length,
    assignedRobots,
    assignedRobotsText: assignedRobots.length > 0 ? assignedRobots.map((r) => r.name).join(', ') : 'None assigned',
    objectives,
    completedObjectivesText: `${completedCount} of ${objectives.length}`,
  };
}

export function MissionProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { settings, systemSettings, playAlertSound } = useSettings();

  // ─── Data state ──────────────────────────────────────────────────
  const [robots, setRobots] = useState([]);
  const [detections, setDetections] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [missions, setMissions] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [simulatorStatus, setSimulatorStatus] = useState(null);
  const [activeMissionId, setActiveMissionId] = useState(null);
  const [liveTickOffset, setLiveTickOffset] = useState(0);

  const robotsRef = useRef([]);
  const missionsRef = useRef([]);
  const seenAlertIdsRef = useRef(null);
  const simFrameRef = useRef(null);

  const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

  // ─── Loading / error state ───────────────────────────────────────
  const [loading, setLoading] = useState({
    dashboard: false,
    robots: false,
    detections: false,
    alerts: false,
    missions: false,
  });
  const [actionLoading, setActionLoading] = useState({});
  const [errors, setErrors] = useState({
    dashboard: null,
    robots: null,
    detections: null,
    alerts: null,
    missions: null,
  });

  // ─── Toast notifications ─────────────────────────────────────────
  const [notifications, setNotifications] = useState([]);

  const addNotification = useCallback(
    (message, type = 'info', forceSound = true) => {
      const id = Date.now() + Math.random();
      const timeoutMs = (Number(settings?.toastDurationSec) || 5) * 1000;
      setNotifications((prev) => [...prev, { id, message, type, time: new Date().toLocaleTimeString() }]);
      if (forceSound) {
        if (type === 'error' || type === 'warning') {
          playAlertSound('HIGH');
        } else {
          playAlertSound('MEDIUM');
        }
      }
      setTimeout(() => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      }, timeoutMs);
    },
    [playAlertSound, settings?.toastDurationSec]
  );

  const removeNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // ─── Data fetchers ───────────────────────────────────────────────
  const fetchDashboard = useCallback(async (missionIdOverride = null) => {
    setLoading((l) => ({ ...l, dashboard: true }));
    setErrors((e) => ({ ...e, dashboard: null }));
    try {
      const data = await getDashboardSummary(missionIdOverride);
      setDashboardSummary(data);
      setLiveTickOffset(0);
      return data;
    } catch (err) {
      setErrors((e) => ({ ...e, dashboard: err }));
      throw err;
    } finally {
      setLoading((l) => ({ ...l, dashboard: false }));
    }
  }, []);

  const fetchMissions = useCallback(async () => {
    setLoading((l) => ({ ...l, missions: true }));
    setErrors((e) => ({ ...e, missions: null }));
    try {
      const data = await missionApi.getMissions();
      const rawMissions = data?.missions || [];
      const normalized = rawMissions.map((m) => normalizeMission(m, robotsRef.current));
      missionsRef.current = normalized;
      setMissions(normalized);
      setLiveTickOffset(0);

      setActiveMissionId((prev) => {
        if (prev && normalized.some((m) => m.id === prev)) return prev;
        const active = normalized.find((m) => m.status === 'ACTIVE');
        return active?.id || normalized[0]?.id || null;
      });
      return normalized;
    } catch (err) {
      setErrors((e) => ({ ...e, missions: err }));
      throw err;
    } finally {
      setLoading((l) => ({ ...l, missions: false }));
    }
  }, []);

  const fetchRobots = useCallback(async () => {
    setLoading((l) => ({ ...l, robots: true }));
    setErrors((e) => ({ ...e, robots: null }));
    try {
      const data = await robotApi.getRobots();
      const rawRobots = data?.robots || [];
      const normalized = rawRobots.map(normalizeRobot);
      robotsRef.current = normalized;
      setRobots(normalized);
      return normalized;
    } catch (err) {
      setErrors((e) => ({ ...e, robots: err }));
      throw err;
    } finally {
      setLoading((l) => ({ ...l, robots: false }));
    }
  }, []);

  const fetchDetections = useCallback(async () => {
    setLoading((l) => ({ ...l, detections: true }));
    setErrors((e) => ({ ...e, detections: null }));
    try {
      const data = await detectionApi.getDetections();
      const rawDetections = data?.detections || [];
      const robotMap = {};
      robotsRef.current.forEach((r) => {
        robotMap[r.id] = r;
      });
      const missionMap = {};
      missionsRef.current.forEach((m) => {
        missionMap[m.id] = m;
      });
      const normalized = rawDetections.map((d) => normalizeDetection(d, robotMap, missionMap));
      setDetections(normalized);
      return normalized;
    } catch (err) {
      setErrors((e) => ({ ...e, detections: err }));
      throw err;
    } finally {
      setLoading((l) => ({ ...l, detections: false }));
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    setLoading((l) => ({ ...l, alerts: true }));
    setErrors((e) => ({ ...e, alerts: null }));
    try {
      const data = await alertApiService.getAlerts();
      const rawAlerts = data?.alerts || [];
      const robotMap = {};
      robotsRef.current.forEach((r) => {
        robotMap[r.id] = r;
      });
      const missionMap = {};
      missionsRef.current.forEach((m) => {
        missionMap[m.id] = m;
      });
      const normalized = rawAlerts.map((a) => normalizeAlert(a, robotMap, missionMap));
      setAlerts(normalized);

      const minRank = SEVERITY_RANK[settings?.minAlertSeverity || 'MEDIUM'] || 2;
      if (seenAlertIdsRef.current === null) {
        seenAlertIdsRef.current = new Set(normalized.map((a) => a.id));
      } else {
        normalized.forEach((a) => {
          if (!seenAlertIdsRef.current.has(a.id)) {
            seenAlertIdsRef.current.add(a.id);
            const rank = SEVERITY_RANK[a.severity] || 1;
            if (!a.acknowledged && rank >= minRank) {
              const notifType = rank >= 3 ? 'error' : 'warning';
              addNotification(`${a.severity}: ${a.title}`, notifType, true);
            }
          }
        });
      }
      return normalized;
    } catch (err) {
      setErrors((e) => ({ ...e, alerts: err }));
      throw err;
    } finally {
      setLoading((l) => ({ ...l, alerts: false }));
    }
  }, [addNotification, settings?.minAlertSeverity]);

  const fetchSimulatorStatus = useCallback(async () => {
    try {
      const data = await simulatorApi.getSimulatorStatus();
      setSimulatorStatus(data);
      const nextFrame = data?.telemetry?.frames_processed ?? null;
      if (nextFrame !== null && simFrameRef.current !== null && nextFrame !== simFrameRef.current) {
        await Promise.allSettled([fetchRobots(), fetchDetections(), fetchAlerts(), fetchDashboard()]);
      }
      if (nextFrame !== null) {
        simFrameRef.current = nextFrame;
      }
      return data;
    } catch {
      return null;
    }
  }, [fetchRobots, fetchDetections, fetchAlerts, fetchDashboard]);

  const triggerSimulatorSync = useCallback(async () => {
    setActionLoading((prev) => ({ ...prev, sim_sync: true }));
    try {
      const data = await simulatorApi.syncSimulatorNow();
      setSimulatorStatus(data);
      await Promise.allSettled([fetchRobots(), fetchDetections(), fetchAlerts(), fetchDashboard()]);
      return data;
    } finally {
      setActionLoading((prev) => ({ ...prev, sim_sync: false }));
    }
  }, [fetchRobots, fetchDetections, fetchAlerts, fetchDashboard]);

  const refreshAll = useCallback(async () => {
    const baseResults = await Promise.allSettled([
      fetchRobots(),
      fetchMissions(),
      fetchDashboard(),
    ]);
    const detailResults = await Promise.allSettled([
      fetchDetections(),
      fetchAlerts(),
      fetchSimulatorStatus(),
    ]);
    const allResults = [...baseResults, ...detailResults];
    const failed = allResults.filter((r) => r.status === 'rejected');
    return {
      ok: failed.length === 0,
      failedCount: failed.length,
      firstError: failed[0]?.reason || null,
    };
  }, [fetchDashboard, fetchMissions, fetchRobots, fetchDetections, fetchAlerts, fetchSimulatorStatus]);

  // ─── Polling effect ──────────────────────────────────────────────
  const intervalRef = useRef(null);
  const simIntervalRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setRobots([]);
      setDetections([]);
      setAlerts([]);
      setMissions([]);
      setSimulatorStatus(null);
      simFrameRef.current = null;
      robotsRef.current = [];
      missionsRef.current = [];
      setDashboardSummary(null);
      setActiveMissionId(null);
      return;
    }

    refreshAll();

    const pollIntervalMs = (settings?.refreshRate ? Number(settings.refreshRate) : 8) * 1000;
    intervalRef.current = setInterval(() => {
      refreshAll();
    }, pollIntervalMs);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isAuthenticated, refreshAll, settings?.refreshRate]);

  // Fast live simulator status polling
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!systemSettings?.simulator_sync_enabled || systemSettings?.simulator_adapter === 'DISABLED') return;

    const simMs = Math.max(2, Number(systemSettings?.simulator_poll_interval_sec || 3)) * 1000;
    simIntervalRef.current = setInterval(() => {
      fetchSimulatorStatus();
    }, simMs);

    return () => {
      if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    };
  }, [
    isAuthenticated,
    fetchSimulatorStatus,
    systemSettings?.simulator_sync_enabled,
    systemSettings?.simulator_adapter,
    systemSettings?.simulator_poll_interval_sec,
  ]);

  // Live 1s clock tick while active sortie is running
  const hasActiveMission =
    missions.some((m) => m.status === 'ACTIVE') || dashboardSummary?.active_mission_status === 'ACTIVE';

  useEffect(() => {
    if (!isAuthenticated || !hasActiveMission) return;
    const timer = setInterval(() => {
      setLiveTickOffset((t) => t + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isAuthenticated, hasActiveMission]);

  // ─── Action: Update detection status (Confirm / Dismiss) ──────────
  const updateDetectionStatus = useCallback(
    async (detectionId, newStatus) => {
      const actionKey = `det_${detectionId}_${newStatus}`;
      setActionLoading((prev) => ({ ...prev, [actionKey]: true }));
      try {
        if (newStatus === 'CONFIRMED') {
          await detectionApi.confirmDetection(detectionId);
          addNotification('Detection confirmed', 'success');
        } else if (newStatus === 'DISMISSED') {
          await detectionApi.dismissDetection(detectionId);
          addNotification('Detection dismissed', 'warning');
        }
        await Promise.all([fetchDetections(), fetchDashboard()]);
      } catch (err) {
        addNotification(`Failed to update detection: ${err.message}`, 'error');
        throw err;
      } finally {
        setActionLoading((prev) => ({ ...prev, [actionKey]: false }));
      }
    },
    [addNotification, fetchDetections, fetchDashboard]
  );

  // ─── Action: Mission control (Start / Pause / Resume / Stop) ───────
  const updateMissionStatus = useCallback(
    async (missionId, newStatus) => {
      const actionKey = `mission_${missionId}_${newStatus}`;
      setActionLoading((prev) => ({ ...prev, [actionKey]: true }));
      try {
        let result;
        switch (newStatus) {
          case 'ACTIVE':
            result = await missionApi.startMission(missionId);
            addNotification('Mission started', 'success');
            break;
          case 'PAUSED':
            result = await missionApi.pauseMission(missionId);
            addNotification('Mission paused', 'info');
            break;
          case 'RESUMED':
            result = await missionApi.resumeMission(missionId);
            addNotification('Mission resumed', 'success');
            break;
          case 'COMPLETED':
          case 'ABORTED':
            result = await missionApi.stopMission(missionId);
            addNotification('Mission completed', 'warning');
            break;
          default:
            break;
        }
        await Promise.all([fetchMissions(), fetchDashboard()]);
        return result;
      } catch (err) {
        addNotification(`Mission command failed: ${err.message}`, 'error');
        throw err;
      } finally {
        setActionLoading((prev) => ({ ...prev, [actionKey]: false }));
      }
    },
    [addNotification, fetchMissions, fetchDashboard]
  );

  // ─── Action: Delete mission ──────────────────────────────────────
  const handleDeleteMission = useCallback(
    async (missionId) => {
      const actionKey = `delete_mission_${missionId}`;
      setActionLoading((prev) => ({ ...prev, [actionKey]: true }));
      try {
        await missionApi.deleteMission(missionId);
        addNotification('Mission deleted', 'info');
        await Promise.all([fetchMissions(), fetchRobots(), fetchDashboard()]);
      } catch (err) {
        addNotification(`Failed to delete mission: ${err.message}`, 'error');
        throw err;
      } finally {
        setActionLoading((prev) => ({ ...prev, [actionKey]: false }));
      }
    },
    [addNotification, fetchMissions, fetchRobots, fetchDashboard]
  );

  // ─── Action: Update robot telemetry/task ─────────────────────────
  const updateRobotStatus = useCallback(
    async (robotId, newStatus, currentTask, extraPayload = {}) => {
      const actionKey = `robot_${robotId}`;
      setActionLoading((prev) => ({ ...prev, [actionKey]: true }));
      try {
        const backendStatus = newStatus === 'PAUSED' ? 'IDLE' : newStatus;
        const payload = { ...extraPayload };
        if (backendStatus) payload.status = backendStatus;
        if (currentTask !== undefined && currentTask !== null) payload.current_task = currentTask;
        await robotApi.updateRobot(robotId, payload);
        addNotification(`Robot updated (${backendStatus || 'assigned'})`, 'success');
        await Promise.all([fetchRobots(), fetchMissions(), fetchDashboard()]);
      } catch (err) {
        addNotification(`Failed to update robot: ${err.message}`, 'error');
        throw err;
      } finally {
        setActionLoading((prev) => ({ ...prev, [actionKey]: false }));
      }
    },
    [addNotification, fetchRobots, fetchMissions, fetchDashboard]
  );

  // ─── Action: Acknowledge alert ───────────────────────────────────
  const handleAcknowledgeAlert = useCallback(
    async (alertId) => {
      const actionKey = `alert_${alertId}`;
      setActionLoading((prev) => ({ ...prev, [actionKey]: true }));
      try {
        await alertApiService.acknowledgeAlert(alertId);
        addNotification('Alert acknowledged', 'success');
        await Promise.all([fetchAlerts(), fetchDashboard()]);
      } catch (err) {
        addNotification(`Failed to acknowledge alert: ${err.message}`, 'error');
      } finally {
        setActionLoading((prev) => ({ ...prev, [actionKey]: false }));
      }
    },
    [addNotification, fetchAlerts, fetchDashboard]
  );

  // ─── Action: Create mission ──────────────────────────────────────
  const handleCreateMission = useCallback(
    async ({ name, description, target_area }) => {
      setActionLoading((prev) => ({ ...prev, create_mission: true }));
      try {
        const newMission = await missionApi.createMission({ name, description, target_area });
        addNotification(`Mission "${name}" created`, 'success');
        await Promise.all([fetchMissions(), fetchDashboard()]);
        if (newMission?.id) {
          setActiveMissionId(newMission.id);
        }
        return newMission;
      } catch (err) {
        addNotification(`Failed to create mission: ${err.message}`, 'error');
        throw err;
      } finally {
        setActionLoading((prev) => ({ ...prev, create_mission: false }));
      }
    },
    [addNotification, fetchMissions, fetchDashboard]
  );

  // ─── Derived values ──────────────────────────────────────────────
  const activeMission =
    (dashboardSummary?.active_mission_id &&
      missions.find((m) => m.id === dashboardSummary.active_mission_id)) ||
    missions.find((m) => m.status === 'ACTIVE') ||
    missions.find((m) => m.id === activeMissionId) ||
    missions[0] ||
    null;

  const liveMissions = missions.map((m) => {
    if (m.status !== 'ACTIVE') return m;
    const totalSec = m.durationSec + liveTickOffset;
    return {
      ...m,
      durationSec: totalSec,
      duration: formatDurationSeconds(totalSec),
    };
  });

  const liveActiveMission = activeMission
    ? liveMissions.find((m) => m.id === activeMission.id) || activeMission
    : null;

  const isBackendOnline = !errors.dashboard && !errors.missions && !errors.robots;

  return (
    <MissionContext.Provider
      value={{
        // Data
        robots,
        detections,
        alerts,
        missions: liveMissions,
        dashboardSummary,
        simulatorStatus,
        activeMission: liveActiveMission,
        activeMissionId,
        setActiveMissionId,
        liveTickOffset,
        isBackendOnline,

        // State
        loading,
        actionLoading,
        errors,
        notifications,

        // Actions
        addNotification,
        removeNotification,
        updateDetectionStatus,
        updateMissionStatus,
        deleteMission: handleDeleteMission,
        updateRobotStatus,
        acknowledgeAlert: handleAcknowledgeAlert,
        createMission: handleCreateMission,

        // Refresh
        refreshAll,
        fetchDashboard,
        fetchMissions,
        fetchRobots,
        fetchDetections,
        fetchAlerts,
        fetchSimulatorStatus,
        triggerSimulatorSync,
      }}
    >
      {children}
    </MissionContext.Provider>
  );
}

export function useMission() {
  const context = useContext(MissionContext);
  if (!context) {
    throw new Error('useMission must be used within a MissionProvider');
  }
  return context;
}
