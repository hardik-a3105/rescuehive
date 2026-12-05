import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  LogOut,
  Menu,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useMission } from '../../context/MissionContext';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from './StatusBadge';

export function Topbar({ onToggleSidebar }) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { activeMission, alerts, isBackendOnline, acknowledgeAlert } = useMission();
  const { user, logout } = useAuth();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const notifRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getInitials = (name) => {
    if (!name) return 'OP';
    return name
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#070b14]/95 sticky top-0 z-40 px-4 sm:px-6 flex items-center justify-between shrink-0 transition-colors">
      {/* Left: Brand & Current Mission */}
      <div className="flex items-center gap-3 sm:gap-5 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden transition-colors"
          title="Toggle Navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-slate-950 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white block leading-tight">
              RescueHive
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs hidden sm:block">
              {activeMission?.name || 'No active mission'}
            </p>
          </div>
        </div>

        {activeMission && (
          <div className="hidden md:flex items-center pl-4 border-l border-slate-200 dark:border-slate-800">
            <StatusBadge status={activeMission.status} />
          </div>
        )}
      </div>

      {/* Right Controls: System Status, Theme, Alerts, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div
          className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs"
          title={isBackendOnline ? 'Connected to server' : 'Server unreachable'}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isBackendOnline ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />
          <span
            className={`hidden sm:inline font-medium ${
              isBackendOnline
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isBackendOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        <button
          onClick={toggleTheme}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-500 transition-colors"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-cyan-600" />
          )}
        </button>

        {/* Alerts Bell */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-500 transition-colors relative"
            title="Alerts"
          >
            <Bell className="w-4 h-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center">
                {unreadAlertsCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-4 z-50 text-xs">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800 mb-3">
                <span className="font-semibold text-slate-900 dark:text-white text-sm">
                  Alerts
                </span>
                <span className="text-xs text-slate-400">
                  {unreadAlertsCount} unread
                </span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {alerts.length === 0 ? (
                  <p className="text-slate-400 text-center py-4 text-xs">
                    No active alerts.
                  </p>
                ) : (
                  alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        alert.severity === 'HIGH' || alert.severity === 'CRITICAL'
                          ? 'border-rose-500/30 bg-rose-500/5'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
                      }`}
                    >
                      <div className="flex justify-between font-semibold items-center gap-2">
                        <span className="text-slate-900 dark:text-slate-100 truncate">{alert.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-slate-400 font-normal">{alert.timestamp}</span>
                          {!alert.acknowledged && (
                            <button
                              type="button"
                              onClick={() => acknowledgeAlert(alert.id)}
                              className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25 text-[11px]"
                            >
                              Ack
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {alert.description || alert.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-slate-200 dark:border-slate-800 hover:opacity-90 transition-opacity"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white font-semibold text-xs">
              {getInitials(user?.name)}
            </div>
            <div className="hidden md:block text-left">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight truncate max-w-[140px]">
                {user?.name || 'Operator'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight capitalize">
                {user?.role?.replace('_', ' ').toLowerCase() || 'operator'}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2 z-50 text-xs">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white truncate">{user?.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 mt-1 rounded-xl text-rose-500 hover:bg-rose-500/10 transition-colors font-medium text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
