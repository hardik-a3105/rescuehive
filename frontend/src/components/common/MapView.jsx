import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  MapPin,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { Button } from '../ui/Button';

export function MapView({
  robots = [],
  detections = [],
  simulatorStatus = null,
  onSelectRobot,
  selectedRobotId,
  onConfirmDetection,
  onDismissDetection,
  onActionRobot,
}) {
  const containerRef = useRef(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const [showPaths, setShowPaths] = useState(true);
  const [showObstacles, setShowObstacles] = useState(true);
  const [showVictims, setShowVictims] = useState(true);
  const [showHazards, setShowHazards] = useState(true);

  const [activeItem, setActiveItem] = useState(null);
  const [cursorWorld, setCursorWorld] = useState({ x: 0, y: 0 });

  const mapWidth = 960;
  const mapHeight = 520;
  const centerX = mapWidth / 2;
  const centerY = mapHeight / 2;

  const trailPoints = simulatorStatus?.trail || [];
  const obstaclePoints = simulatorStatus?.obstacles || [];

  const { baseScale } = useMemo(() => {
    const allX = [0];
    const allY = [0];

    robots.forEach((r) => {
      const px = typeof r.position?.x === 'number' ? r.position.x : (r.x ?? 0);
      const py = typeof r.position?.y === 'number' ? r.position.y : (r.y ?? 0);
      allX.push(px);
      allY.push(py);
    });

    trailPoints.forEach((pt) => {
      allX.push(pt.x);
      allY.push(pt.y);
    });

    obstaclePoints.forEach((ob) => {
      allX.push(ob.x);
      allY.push(ob.y);
    });

    detections
      .filter((d) => typeof d.x === 'number' && typeof d.y === 'number')
      .forEach((d) => {
        allX.push(d.x);
        allY.push(d.y);
      });

    const maxAbsX = Math.max(8, ...allX.map(Math.abs));
    const maxAbsY = Math.max(6, ...allY.map(Math.abs));
    const scale = Math.min((mapWidth * 0.38) / maxAbsX, (mapHeight * 0.38) / maxAbsY);

    return { baseScale: Math.max(12, Math.min(48, scale)) };
  }, [robots, detections, trailPoints, obstaclePoints]);

  const effectiveScale = baseScale * zoom;

  const toScreenX = (x) => centerX + pan.x + (x ?? 0) * effectiveScale;
  const toScreenY = (y) => centerY + pan.y - (y ?? 0) * effectiveScale;

  const toWorldX = (screenX) => (screenX - centerX - pan.x) / effectiveScale;
  const toWorldY = (screenY) => -(screenY - centerY - pan.y) / effectiveScale;

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * mapWidth;
      const svgY = ((e.clientY - rect.top) / rect.height) * mapHeight;
      setCursorWorld({
        x: Number(toWorldX(svgX).toFixed(2)),
        y: Number(toWorldY(svgY).toFixed(2)),
      });
    }

    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (selectedRobotId) {
      const target = robots.find((r) => r.id === selectedRobotId);
      if (target) {
        const tx = typeof target.position?.x === 'number' ? target.position.x : (target.x ?? 0);
        const ty = typeof target.position?.y === 'number' ? target.position.y : (target.y ?? 0);
        setPan({
          x: -tx * effectiveScale,
          y: ty * effectiveScale,
        });
      }
    }
  }, [selectedRobotId]);

  const getRobotColor = (robot, idx) => {
    if (robot.robot_id === simulatorStatus?.robot_id) {
      return { stroke: '#06b6d4', bg: 'rgba(6, 182, 212, 0.18)', text: '#38bdf8' };
    }
    const isUAV =
      robot.robot_type === 'UAV' ||
      (robot.name && robot.name.toLowerCase().includes('uav')) ||
      (robot.type && robot.type.includes('UAV')) ||
      (robot.name && robot.name.toLowerCase().includes('hawk'));
    if (isUAV) return { stroke: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)', text: '#c084fc' };
    if (idx === 0 || robot.name?.includes('Alpha')) return { stroke: '#0ea5e9', bg: 'rgba(14, 165, 233, 0.16)', text: '#38bdf8' };
    return { stroke: '#10b981', bg: 'rgba(16, 185, 129, 0.16)', text: '#34d399' };
  };

  const locatedDetections = detections.filter(
    (d) => typeof d.x === 'number' && typeof d.y === 'number'
  );
  const unlocatedCount = detections.length - locatedDetections.length;

  const victimDetections = locatedDetections.filter(
    (d) => (d.type === 'Victim' || d.detection_type === 'PERSON') && d.status !== 'DISMISSED'
  );
  const hazardDetections = locatedDetections.filter(
    (d) =>
      d.type !== 'Victim' &&
      d.detection_type !== 'PERSON' &&
      d.type !== 'Emergency Exit' &&
      d.detection_type !== 'EMERGENCY_EXIT' &&
      d.status !== 'DISMISSED'
  );
  const exitDetections = locatedDetections.filter(
    (d) => d.type === 'Emergency Exit' || d.detection_type === 'EMERGENCY_EXIT'
  );

  const simStatusLabel = simulatorStatus?.status || 'OFFLINE';
  const simBadgeClass =
    simStatusLabel === 'CONNECTED'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : simStatusLabel === 'STALE' || simStatusLabel === 'RECONNECTING'
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : 'bg-slate-800 text-slate-400 border-slate-700';

  const trailPolylinePoints = trailPoints
    .map((pt) => `${toScreenX(pt.x)},${toScreenY(pt.y)}`)
    .join(' ');

  return (
    <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#060a14] overflow-hidden shadow-lg flex flex-col select-none">
      {/* Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 text-xs z-10">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-slate-200 font-semibold">
            <MapPin className="w-4 h-4 text-cyan-400" />
            <span>Disaster Zone Map</span>
          </div>

          {simulatorStatus && (
            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${simBadgeClass}`}>
              Bridge: {simStatusLabel}
              {simulatorStatus.telemetry?.front_obstacle_m !== undefined &&
              simulatorStatus.telemetry?.front_obstacle_m !== null
                ? ` • Front Obstacle: ${simulatorStatus.telemetry.front_obstacle_m.toFixed(2)}m`
                : ''}
            </span>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setShowPaths(!showPaths)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                showPaths ? 'bg-cyan-500/20 text-cyan-300 font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Trails
            </button>
            <button
              type="button"
              onClick={() => setShowObstacles(!showObstacles)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                showObstacles ? 'bg-orange-500/20 text-orange-300 font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Obstacles ({obstaclePoints.length})
            </button>
            <button
              type="button"
              onClick={() => setShowVictims(!showVictims)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                showVictims ? 'bg-rose-500/20 text-rose-300 font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Victims ({victimDetections.length})
            </button>
            <button
              type="button"
              onClick={() => setShowHazards(!showHazards)}
              className={`px-2.5 py-1 rounded text-xs transition-colors ${
                showHazards ? 'bg-amber-500/20 text-amber-300 font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Hazards ({hazardDetections.length})
            </button>
          </div>

          <div className="flex items-center border border-slate-800 rounded-lg bg-slate-950">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(z + 0.25, 3))}
              className="p-1.5 hover:text-cyan-400 text-slate-400"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs text-slate-400 tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(z - 0.25, 0.5))}
              className="p-1.5 hover:text-cyan-400 text-slate-400"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1.5 hover:text-cyan-400 text-slate-400 border-l border-slate-800"
              title="Reset View"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* SVG Map Canvas */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`relative w-full overflow-hidden bg-[#050914] aspect-[16/9] min-h-[430px] max-h-[600px] flex items-center justify-center ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <svg viewBox={`0 0 ${mapWidth} ${mapHeight}`} className="w-full h-full select-none">
          <defs>
            <pattern
              id="fineGrid"
              width={effectiveScale}
              height={effectiveScale}
              patternUnits="userSpaceOnUse"
              x={centerX + pan.x}
              y={centerY + pan.y}
            >
              <path
                d={`M ${effectiveScale} 0 L 0 0 0 ${effectiveScale}`}
                fill="none"
                stroke="rgba(56, 189, 248, 0.04)"
                strokeWidth="1"
              />
            </pattern>

            <pattern
              id="majorGrid"
              width={5 * effectiveScale}
              height={5 * effectiveScale}
              patternUnits="userSpaceOnUse"
              x={centerX + pan.x}
              y={centerY + pan.y}
            >
              <path
                d={`M ${5 * effectiveScale} 0 L 0 0 0 ${5 * effectiveScale}`}
                fill="none"
                stroke="rgba(56, 189, 248, 0.11)"
                strokeWidth="1.2"
              />
            </pattern>
          </defs>

          <rect width={mapWidth} height={mapHeight} fill="#050914" />
          <rect width={mapWidth} height={mapHeight} fill="url(#fineGrid)" />
          <rect width={mapWidth} height={mapHeight} fill="url(#majorGrid)" />

          {/* Reference Origin Axes */}
          <line x1={0} y1={toScreenY(0)} x2={mapWidth} y2={toScreenY(0)} stroke="rgba(56, 189, 248, 0.2)" strokeWidth="1" />
          <line x1={toScreenX(0)} y1={0} x2={toScreenX(0)} y2={mapHeight} stroke="rgba(56, 189, 248, 0.2)" strokeWidth="1" />

          {/* Cardinal Indicators */}
          <text x={toScreenX(0)} y={18} textAnchor="middle" fill="rgba(148, 163, 184, 0.65)" fontSize="10" fontWeight="600">N</text>
          <text x={toScreenX(0)} y={mapHeight - 10} textAnchor="middle" fill="rgba(148, 163, 184, 0.65)" fontSize="10" fontWeight="600">S</text>
          <text x={mapWidth - 16} y={toScreenY(0) - 6} fill="rgba(148, 163, 184, 0.65)" fontSize="10" fontWeight="600">E</text>
          <text x={12} y={toScreenY(0) - 6} fill="rgba(148, 163, 184, 0.65)" fontSize="10" fontWeight="600">W</text>

          {/* World Origin (0, 0) */}
          <g>
            <circle cx={toScreenX(0)} cy={toScreenY(0)} r={6} fill="#090d18" stroke="#06b6d4" strokeWidth="1.8" />
            <circle cx={toScreenX(0)} cy={toScreenY(0)} r={2} fill="#06b6d4" />
            <text x={toScreenX(0)} y={toScreenY(0) + 17} textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="600">
              Origin (0, 0)
            </text>
          </g>

          {/* Real Gazebo Robot Movement Trail (from robot_pose_history) */}
          {showPaths && trailPoints.length > 1 && (
            <g>
              <polyline
                fill="none"
                stroke="#06b6d4"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={trailPolylinePoints}
                opacity="0.8"
              />
              <circle
                cx={toScreenX(trailPoints[0].x)}
                cy={toScreenY(trailPoints[0].y)}
                r={3.5}
                fill="#06b6d4"
                stroke="#050914"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Non-simulator robot straight displacement line if moved */}
          {showPaths &&
            robots.map((robot, idx) => {
              if (robot.robot_id === simulatorStatus?.robot_id) return null;
              const rx = typeof robot.position?.x === 'number' ? robot.position.x : (robot.x ?? 0);
              const ry = typeof robot.position?.y === 'number' ? robot.position.y : (robot.y ?? 0);
              const isOffline = robot.status === 'OFFLINE' || robot.connection_status === 'DISCONNECTED';
              if (isOffline || (Math.abs(rx) < 0.05 && Math.abs(ry) < 0.05)) {
                return null;
              }
              const style = getRobotColor(robot, idx);
              return (
                <line
                  key={`trail-${robot.id}`}
                  x1={toScreenX(0)}
                  y1={toScreenY(0)}
                  x2={toScreenX(rx)}
                  y2={toScreenY(ry)}
                  stroke={style.stroke}
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  opacity="0.5"
                />
              );
            })}

          {/* Real Historical Sensed Obstacle Readings */}
          {showObstacles &&
            obstaclePoints.map((ob, idx) => (
              <circle
                key={`obs-hist-${idx}`}
                cx={toScreenX(ob.x)}
                cy={toScreenY(ob.y)}
                r={3}
                fill={ob.distance_m < 1.0 ? 'rgba(244, 63, 94, 0.7)' : 'rgba(251, 146, 60, 0.65)'}
              />
            ))}

          {/* Live Front Obstacle Range Ray from Robot Pose & Yaw */}
          {showObstacles &&
            robots.map((robot) => {
              if (typeof robot.front_obstacle_m !== 'number' || robot.front_obstacle_m <= 0) return null;
              const rx = typeof robot.position?.x === 'number' ? robot.position.x : (robot.x ?? 0);
              const ry = typeof robot.position?.y === 'number' ? robot.position.y : (robot.y ?? 0);
              const yaw = typeof robot.yaw === 'number' ? robot.yaw : 0;
              const dist = Math.min(robot.front_obstacle_m, 15);
              const ox = rx + Math.cos(yaw) * dist;
              const oy = ry + Math.sin(yaw) * dist;
              const sx1 = toScreenX(rx);
              const sy1 = toScreenY(ry);
              const sx2 = toScreenX(ox);
              const sy2 = toScreenY(oy);
              const isClose = dist < 1.0;
              const obsColor = isClose ? '#f43f5e' : '#fb923c';

              // Perpendicular obstacle bar
              const px = -Math.sin(yaw) * 10;
              const py = -Math.cos(yaw) * 10;

              return (
                <g key={`live-obs-${robot.id}`}>
                  <line
                    x1={sx1}
                    y1={sy1}
                    x2={sx2}
                    y2={sy2}
                    stroke={obsColor}
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={sx2 - px}
                    y1={sy2 - py}
                    x2={sx2 + px}
                    y2={sy2 + py}
                    stroke={obsColor}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <rect x={sx2 + 6} y={sy2 - 14} width={44} height={15} rx={3} fill="#0a0f1d" stroke={obsColor} strokeWidth="0.8" />
                  <text x={sx2 + 28} y={sy2 - 3.5} textAnchor="middle" fill={obsColor} fontSize="8.5" fontWeight="600">
                    {dist.toFixed(2)}m
                  </text>
                </g>
              );
            })}

          {/* Emergency Exit Markers */}
          {exitDetections.map((exit) => {
            const ex = typeof exit.location?.x === 'number' ? exit.location.x : (exit.x ?? 0);
            const ey = typeof exit.location?.y === 'number' ? exit.location.y : (exit.y ?? 0);
            const sx = toScreenX(ex);
            const sy = toScreenY(ey);

            return (
              <g key={`exit-${exit.id}`} className="cursor-pointer" onClick={() => setActiveItem(exit)}>
                <rect x={sx - 7} y={sy - 7} width={14} height={14} rx={3} fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
                <text x={sx} y={sy - 12} textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="600">
                  Exit
                </text>
              </g>
            );
          })}

          {/* Hazard Markers */}
          {showHazards &&
            hazardDetections.map((hazard) => {
              const hx = typeof hazard.location?.x === 'number' ? hazard.location.x : (hazard.x ?? 0);
              const hy = typeof hazard.location?.y === 'number' ? hazard.location.y : (hazard.y ?? 0);
              const sx = toScreenX(hx);
              const sy = toScreenY(hy);
              const isFire = hazard.type === 'Fire' || hazard.detection_type === 'FIRE';

              return (
                <g key={`hazard-${hazard.id}`} className="cursor-pointer" onClick={() => setActiveItem(hazard)}>
                  <circle cx={sx} cy={sy} r={11} fill={isFire ? 'rgba(239, 68, 68, 0.2)' : 'rgba(245, 158, 11, 0.2)'} />
                  <circle cx={sx} cy={sy} r={6} fill={isFire ? '#ef4444' : '#f59e0b'} stroke="#ffffff" strokeWidth="1.5" />
                  <rect x={sx - 34} y={sy - 22} width={68} height={15} rx={4} fill="#0a0f1d" stroke={isFire ? '#f87171' : '#fbbf24'} strokeWidth="0.8" />
                  <text x={sx} y={sy - 11.5} textAnchor="middle" fill={isFire ? '#fca5a5' : '#fcd34d'} fontSize="8.5" fontWeight="600">
                    {hazard.type || 'Hazard'}
                  </text>
                </g>
              );
            })}

          {/* Victim Markers */}
          {showVictims &&
            victimDetections.map((victim) => {
              const vx = typeof victim.location?.x === 'number' ? victim.location.x : (victim.x ?? 0);
              const vy = typeof victim.location?.y === 'number' ? victim.location.y : (victim.y ?? 0);
              const sx = toScreenX(vx);
              const sy = toScreenY(vy);
              const confPercent = Math.round((victim.confidence ?? 0) * 100);

              return (
                <g key={`victim-${victim.id}`} className="cursor-pointer" onClick={() => setActiveItem(victim)}>
                  <circle cx={sx} cy={sy} r={12} fill="rgba(244, 63, 94, 0.25)" />
                  <circle cx={sx} cy={sy} r={6.5} fill="#f43f5e" stroke="#ffffff" strokeWidth="1.8" />
                  <rect x={sx - 40} y={sy - 24} width={80} height={15} rx={4} fill="#0d111e" stroke="#f43f5e" strokeWidth="1" />
                  <text x={sx} y={sy - 13} textAnchor="middle" fill="#fda4af" fontSize="8.5" fontWeight="600">
                    Victim ({confPercent}%)
                  </text>
                </g>
              );
            })}

          {/* Robots + Orientation Cones */}
          {robots.map((robot, idx) => {
            const rx = typeof robot.position?.x === 'number' ? robot.position.x : (robot.x ?? 0);
            const ry = typeof robot.position?.y === 'number' ? robot.position.y : (robot.y ?? 0);
            const sx = toScreenX(rx);
            const sy = toScreenY(ry);
            const isSelected = selectedRobotId === robot.id;
            const style = getRobotColor(robot, idx);
            const isOffline = robot.status === 'OFFLINE' || robot.connection_status === 'DISCONNECTED';
            const statusDotColor = isOffline
              ? '#64748b'
              : robot.status === 'ERROR'
              ? '#ef4444'
              : robot.status === 'ACTIVE'
              ? '#10b981'
              : robot.status === 'RETURNING'
              ? '#f59e0b'
              : '#38bdf8';

            const hasYaw = typeof robot.yaw === 'number';
            const svgAngleDeg = hasYaw ? (-robot.yaw * 180) / Math.PI : 0;

            return (
              <g
                key={`robot-${robot.id}`}
                className="cursor-pointer"
                onClick={() => {
                  setActiveItem(robot);
                  if (onSelectRobot) onSelectRobot(robot.id);
                }}
              >
                {isSelected && <circle cx={sx} cy={sy} r={22} fill="none" stroke="#38bdf8" strokeWidth="2" />}

                {/* Orientation / Heading FOV cone & pointer when yaw is reported */}
                {hasYaw && !isOffline && (
                  <g transform={`translate(${sx}, ${sy}) rotate(${svgAngleDeg})`}>
                    <polygon points="0,0 38,-14 38,14" fill="rgba(6, 182, 212, 0.16)" />
                    <polygon points="15,0 7,-4.5 7,4.5" fill={style.stroke} />
                  </g>
                )}

                <circle cx={sx} cy={sy} r={15} fill={style.bg} />
                <circle cx={sx} cy={sy} r={10} fill="#090d18" stroke={isSelected ? '#38bdf8' : style.stroke} strokeWidth="2" />
                <circle cx={sx} cy={sy} r={4.5} fill={statusDotColor} />

                <rect x={sx - 54} y={sy + 14} width={108} height={22} rx={4} fill="#070c18" stroke={isSelected ? '#38bdf8' : '#334155'} strokeWidth="1" />
                <text x={sx} y={sy + 25} textAnchor="middle" fill="#e2e8f0" fontSize="9" fontWeight="600">
                  {robot.name || robot.robot_id}
                </text>
                <text x={sx} y={sy + 33} textAnchor="middle" fill={style.text} fontSize="7.5">
                  ({rx.toFixed(2)}, {ry.toFixed(2)}){robot.battery !== null && robot.battery !== undefined ? ` • ${robot.battery}%` : ''}
                </text>
              </g>
            );
          })}

          {/* Scale Bar (Bottom-Right) */}
          <g transform={`translate(${mapWidth - 115}, ${mapHeight - 28})`}>
            <line x1={0} y1={10} x2={2 * effectiveScale} y2={10} stroke="#94a3b8" strokeWidth="2" />
            <line x1={0} y1={6} x2={0} y2={14} stroke="#94a3b8" strokeWidth="1.5" />
            <line x1={2 * effectiveScale} y1={6} x2={2 * effectiveScale} y2={14} stroke="#94a3b8" strokeWidth="1.5" />
            <text x={effectiveScale} y={5} textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="600">
              2m
            </text>
          </g>
        </svg>

        {/* Map Legend */}
        <div className="absolute bottom-3 left-3 bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2 text-[11px] space-y-1 hidden sm:block shadow-lg">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
            <span className="text-slate-300">Robot &amp; Heading</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 bg-cyan-400" />
            <span className="text-slate-300">Recorded Trail</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-400" />
            <span className="text-slate-300">Sensed Obstacle</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span className="text-slate-300">Victim</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-slate-300">Hazard</span>
          </div>
        </div>

        {/* Selected Marker Detail Popover */}
        {activeItem && (
          <div className="absolute top-4 right-4 w-72 bg-slate-900/95 border border-slate-700 rounded-2xl p-4 shadow-xl text-xs z-20 space-y-3">
            <div className="flex items-start justify-between border-b border-slate-800 pb-2">
              <h4 className="font-semibold text-white text-sm">
                {activeItem.name || `${activeItem.type} Detection`}
              </h4>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-slate-300 text-xs">
              {activeItem.status && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Status</span>
                  <StatusBadge status={activeItem.status} />
                </div>
              )}

              {activeItem.sim_state && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Sim State</span>
                  <span className="font-medium text-cyan-400">{activeItem.sim_state}</span>
                </div>
              )}

              {activeItem.battery !== undefined && activeItem.battery !== null && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Battery</span>
                  <span className="font-semibold text-emerald-400 tabular-nums">{activeItem.battery}%</span>
                </div>
              )}

              {typeof activeItem.yaw === 'number' && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Orientation (Yaw)</span>
                  <span className="text-slate-200 font-medium tabular-nums">
                    {((activeItem.yaw * 180) / Math.PI).toFixed(1)}° ({activeItem.yaw.toFixed(2)} rad)
                  </span>
                </div>
              )}

              {typeof activeItem.front_obstacle_m === 'number' && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Front Obstacle</span>
                  <span className="text-orange-400 font-semibold tabular-nums">
                    {activeItem.front_obstacle_m.toFixed(2)} m
                  </span>
                </div>
              )}

              {activeItem.confidence !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Confidence</span>
                  <span className="font-semibold text-cyan-400 tabular-nums">{Math.round(activeItem.confidence * 100)}%</span>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-slate-400">Coordinates</span>
                <span className="text-slate-200 font-medium tabular-nums">
                  ({activeItem.position?.x ?? activeItem.location?.x ?? activeItem.x ?? 0}m, {activeItem.position?.y ?? activeItem.location?.y ?? activeItem.y ?? 0}m)
                </span>
              </div>

              {activeItem.currentTask && (
                <div className="pt-2 border-t border-slate-800">
                  <span className="text-slate-400 block mb-0.5">Task</span>
                  <p className="text-slate-300">{activeItem.currentTask}</p>
                </div>
              )}

              {activeItem.details && (
                <div className="pt-2 border-t border-slate-800">
                  <span className="text-slate-400 block mb-0.5">Details</span>
                  <p className="text-slate-300">{activeItem.details}</p>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-800 flex justify-end gap-2">
              {activeItem.status === 'PENDING' && onConfirmDetection && (
                <>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      onDismissDetection(activeItem.id);
                      setActiveItem(null);
                    }}
                    className="text-xs py-1 px-2.5"
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => {
                      onConfirmDetection(activeItem.id);
                      setActiveItem(null);
                    }}
                    className="text-xs py-1 px-2.5"
                  >
                    Confirm
                  </Button>
                </>
              )}
              {activeItem.robot_id && onActionRobot && !(activeItem.status === 'OFFLINE' || activeItem.connection_status === 'DISCONNECTED') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onActionRobot(activeItem.id, activeItem.status === 'ACTIVE' ? 'IDLE' : 'ACTIVE');
                    setActiveItem(null);
                  }}
                  className="text-xs py-1 px-2.5"
                >
                  {activeItem.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Status Strip */}
      <div className="px-4 py-2 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="text-cyan-400 tabular-nums">
          Cursor: ({cursorWorld.x}m, {cursorWorld.y}m)
        </span>
        <div className="flex items-center gap-3">
          {unlocatedCount > 0 && (
            <span className="text-amber-400">
              {unlocatedCount} unlocated detection{unlocatedCount > 1 ? 's' : ''} omitted
            </span>
          )}
          <span className="text-slate-500">
            Reference Grid (SLAM occupancy map not provided by remote bridge)
          </span>
        </div>
      </div>
    </div>
  );
}
