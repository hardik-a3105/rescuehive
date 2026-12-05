import React from 'react';
import {
  Bot,
  Plane,
  Battery,
  Wifi,
  WifiOff,
  MapPin,
  Activity,
  Play,
  Pause,
  RotateCcw,
  SlidersHorizontal,
  Eye,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { Button } from '../ui/Button';
import { useSettings } from '../../context/SettingsContext';

export function RobotCard({ robot, onAction, onRetask, onInspect, actionLoading = false }) {
  const { formatArea, systemSettings } = useSettings();
  const {
    id,
    name,
    callsign,
    type,
    status,
    battery,
    connection_status,
    signalStrength,
    position,
    currentTask,
    exploredArea,
    last_seen,
  } = robot;

  const isUAV =
    robot.robot_type === 'UAV' ||
    (type && type.includes('UAV')) ||
    (name && name.toLowerCase().includes('uav')) ||
    (name && name.toLowerCase().includes('hawk'));
  const Icon = isUAV ? Plane : Bot;

  const isOffline = status === 'OFFLINE' || connection_status === 'DISCONNECTED';

  const warnBattery = systemSettings?.battery_warning_threshold ?? 30;
  const critBattery = systemSettings?.battery_critical_threshold ?? 15;
  const heartbeatTimeout = systemSettings?.robot_heartbeat_timeout_sec ?? 120;

  const isHeartbeatStale = (() => {
    if (isOffline || !last_seen) return false;
    const seenMs = new Date(last_seen).getTime();
    if (Number.isNaN(seenMs)) return false;
    return (Date.now() - seenMs) / 1000 > heartbeatTimeout;
  })();

  const batteryColor =
    battery === null || battery === undefined
      ? 'text-slate-400'
      : battery > warnBattery
      ? 'text-emerald-500'
      : battery > critBattery
      ? 'text-amber-500'
      : 'text-rose-500';

  const posX = typeof position?.x === 'number' ? position.x.toFixed(1) : typeof robot.x === 'number' ? robot.x.toFixed(1) : '0.0';
  const posY = typeof position?.y === 'number' ? position.y.toFixed(1) : typeof robot.y === 'number' ? robot.y.toFixed(1) : '0.0';

  const signalDisplay = isOffline
    ? 'Offline'
    : typeof signalStrength === 'number'
    ? `${signalStrength} dBm`
    : connection_status === 'WEAK'
    ? 'Weak'
    : 'Connected';

  return (
    <div
      className={`rounded-2xl border p-5 transition-all duration-200 bg-white dark:bg-slate-900/95 border-slate-200 dark:border-slate-800 shadow-sm hover:border-cyan-500/40 flex flex-col justify-between min-h-[320px] ${
        isOffline ? 'opacity-80' : ''
      }`}
    >
      <div>
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isOffline
                  ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 text-slate-400'
                  : 'bg-cyan-500/10 dark:bg-cyan-950/60 border-cyan-500/25 text-cyan-600 dark:text-cyan-400'
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0 truncate">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                  {name}
                </h3>
                {callsign && callsign !== name && (
                  <span className="text-xs text-slate-400 shrink-0">
                    {callsign}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {type || robot.robot_type || 'UGV'}
                {isHeartbeatStale && (
                  <span className="ml-2 text-amber-500 font-medium">• Heartbeat delayed</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onInspect && (
              <button
                type="button"
                onClick={() => onInspect(robot)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 hover:text-cyan-500 hover:border-cyan-500/40 transition-colors"
                title="View Details"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
            <StatusBadge status={status || 'IDLE'} />
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-2.5 my-4 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Battery</span>
              <Battery className={`w-3.5 h-3.5 ${batteryColor}`} />
            </div>
            <div className={`text-sm font-semibold mt-1 tabular-nums ${batteryColor}`}>
              {battery !== null && battery !== undefined ? `${battery}%` : '—'}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Signal</span>
              {isOffline ? (
                <WifiOff className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Wifi className="w-3.5 h-3.5 text-emerald-500" />
              )}
            </div>
            <div className={`text-sm font-semibold mt-1 truncate tabular-nums ${isOffline ? 'text-slate-400' : 'text-slate-900 dark:text-white'}`}>
              {signalDisplay}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Position</span>
              <MapPin className="w-3.5 h-3.5 text-cyan-500" />
            </div>
            <div className="text-xs font-semibold mt-1 text-slate-900 dark:text-white tabular-nums">
              {posX}, {posY}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Explored</span>
              <Activity className="w-3.5 h-3.5 text-cyan-500" />
            </div>
            <div className="text-xs font-semibold mt-1 text-slate-900 dark:text-white truncate tabular-nums">
              {formatArea(exploredArea ?? 0)}
            </div>
          </div>
        </div>

        {/* Task */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 mb-4 min-h-[58px]">
          <span className="text-[11px] text-slate-400 block mb-0.5">Current Task</span>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
            {currentTask || (isOffline ? 'Disconnected' : 'Standby')}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 mt-auto">
        {onAction && !isOffline ? (
          <div className="flex items-center flex-wrap gap-2">
            {status === 'ACTIVE' ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={actionLoading}
                onClick={() => onAction(id, 'IDLE', 'Holding position')}
                className="gap-1.5 text-xs flex-1 justify-center"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                disabled={actionLoading}
                onClick={() => onAction(id, 'ACTIVE', 'Exploring area')}
                className="gap-1.5 text-xs flex-1 justify-center"
              >
                <Play className="w-3.5 h-3.5" />
                Resume
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={actionLoading || status === 'RETURNING'}
              onClick={() => onAction(id, 'RETURNING', 'Returning to base')}
              className="gap-1.5 text-xs text-amber-600 dark:text-amber-400"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Return
            </Button>

            {onRetask && (
              <Button
                variant="outline"
                size="sm"
                disabled={actionLoading}
                onClick={() => onRetask(robot)}
                className="gap-1.5 text-xs"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Assign
              </Button>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs py-1">
            <span className="text-slate-400">
              {isOffline ? 'Disconnected' : `Connected`}
            </span>
            {onInspect && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onInspect(robot)}
                className="text-xs gap-1 py-1 px-3"
              >
                <Eye className="w-3.5 h-3.5" />
                Details
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
