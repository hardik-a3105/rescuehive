import React from 'react';
import { Clock, Compass } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { StatusBadge } from './StatusBadge';
import { useSettings } from '../../context/SettingsContext';

export function MissionProgress({ mission }) {
  const { formatArea } = useSettings();

  if (!mission) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <Compass className="w-4 h-4 text-cyan-500" />
            Mission Progress
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            No active mission. Start or create a mission to track exploration progress.
          </p>
        </CardContent>
      </Card>
    );
  }

  const percent = typeof mission.exploredAreaPercent === 'number' ? mission.exploredAreaPercent : 0;
  const duration = mission.duration || '00:00:00';
  const targetArea =
    typeof mission.targetAreaSqM === 'number' && mission.targetAreaSqM > 0
      ? mission.targetAreaSqM
      : 100;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Compass className="w-4 h-4 text-cyan-500" />
          Mission Progress
        </CardTitle>
        <StatusBadge status={mission.status} />
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900 dark:text-white truncate mr-2">
            {mission.name}
          </span>
          <span className="font-semibold text-cyan-600 dark:text-cyan-400 shrink-0 tabular-nums">
            {percent}%
          </span>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Explored: {formatArea(mission.exploredAreaSqM ?? 0)}</span>
            <span>Target: {formatArea(targetArea)}</span>
          </div>
        </div>

        {/* Elapsed Duration & Assigned Robots */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-cyan-500" />
            Duration
          </span>
          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
            {duration}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
