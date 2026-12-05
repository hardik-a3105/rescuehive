import React from 'react';
import { Bot, Plane } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { Button } from '../ui/Button';
import { useSettings } from '../../context/SettingsContext';

export function RobotTable({ robots = [], onSelectRobot, onAction }) {
  const { formatArea, systemSettings } = useSettings();
  const warnBattery = systemSettings?.battery_warning_threshold ?? 30;
  const critBattery = systemSettings?.battery_critical_threshold ?? 15;
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
          <tr>
            <th className="py-3 px-4 font-semibold">Robot</th>
            <th className="py-3 px-4 font-semibold">Status</th>
            <th className="py-3 px-4 font-semibold">Battery</th>
            <th className="py-3 px-4 font-semibold">Signal</th>
            <th className="py-3 px-4 font-semibold">Position</th>
            <th className="py-3 px-4 font-semibold">Task</th>
            <th className="py-3 px-4 font-semibold">Explored</th>
            {onAction && <th className="py-3 px-4 font-semibold text-right">Action</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {robots.length === 0 ? (
            <tr>
              <td colSpan={onAction ? 8 : 7} className="py-8 px-4 text-center text-slate-400">
                No robots registered.
              </td>
            </tr>
          ) : (
            robots.map((robot) => {
              const isUAV = robot.robot_type === 'UAV' || (robot.type && robot.type.includes('UAV'));
              const Icon = isUAV ? Plane : Bot;
              const isOffline = robot.status === 'OFFLINE' || robot.connection_status === 'DISCONNECTED';
              const batteryColor =
                robot.battery === null || robot.battery === undefined
                  ? 'text-slate-400'
                  : robot.battery > warnBattery
                  ? 'text-emerald-500'
                  : robot.battery > critBattery
                  ? 'text-amber-500'
                  : 'text-rose-500';

              const signalText = isOffline
                ? 'Offline'
                : typeof robot.signalStrength === 'number'
                ? `${robot.signalStrength} dBm`
                : 'Connected';

              return (
                <tr
                  key={robot.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  onClick={() => onSelectRobot && onSelectRobot(robot.id)}
                >
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-500">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {robot.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {robot.callsign}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <StatusBadge status={robot.status} />
                  </td>

                  <td className="py-3.5 px-4 font-semibold tabular-nums">
                    <span className={batteryColor}>
                      {robot.battery !== null && robot.battery !== undefined ? `${robot.battery}%` : '—'}
                    </span>
                  </td>

                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                    {signalText}
                  </td>

                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                    {robot.position?.x ?? 0}, {robot.position?.y ?? 0}
                  </td>

                  <td className="py-3.5 px-4 max-w-xs truncate text-slate-600 dark:text-slate-300" title={robot.currentTask}>
                    {robot.currentTask}
                  </td>

                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatArea(robot.exploredArea ?? 0)}
                  </td>

                  {onAction && (
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      {isOffline ? (
                        <span className="text-xs text-slate-400">
                          Offline
                        </span>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onAction(robot.id, robot.status === 'ACTIVE' ? 'IDLE' : 'ACTIVE')}
                          className="text-xs py-1 px-2.5"
                        >
                          {robot.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
