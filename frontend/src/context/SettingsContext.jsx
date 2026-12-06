import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getSystemSettings, updateSystemSettings as apiUpdateSystemSettings } from '../services/api/settingsApi.js';
import { useAuth } from './AuthContext';

const SettingsContext = createContext();

const STORAGE_KEY = 'rescuehive_workstation_settings';

const DEFAULT_SETTINGS = {
  theme: 'dark', // 'dark' | 'light'
  refreshRate: 8, // seconds: 5, 8, 15, 30
  units: 'metric', // 'metric' | 'imperial'
  soundAlerts: true,
  minAlertSeverity: 'MEDIUM', // 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  toastDurationSec: 5, // 3 | 5 | 8 | 12
  compactMode: false,
};

const DEFAULT_SYSTEM_SETTINGS = {
  simulator_adapter: 'REST_BRIDGE',
  simulator_bridge_url: 'http://localhost:9000',
  simulator_poll_interval_sec: 3,
  simulator_stale_timeout_sec: 15,
  simulator_sync_enabled: true,
  telemetry_ingest_enabled: true,
  sync_mission_coverage: true,
  robot_heartbeat_timeout_sec: 120,
  auto_offline_on_timeout: false,
  battery_warning_threshold: 30,
  battery_critical_threshold: 15,
  ollama_base_url: 'http://localhost:11434',
  ollama_vision_model: 'gemma3:4b',
  ai_analysis_timeout_sec: 120,
  ai_min_confidence: 0.3,
};

export function SettingsProvider({ children }) {
  const { isAuthenticated } = useAuth();

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_SETTINGS,
          theme: parsed.theme || DEFAULT_SETTINGS.theme,
          refreshRate: parsed.refreshRate || DEFAULT_SETTINGS.refreshRate,
          units: parsed.units || DEFAULT_SETTINGS.units,
          soundAlerts: parsed.soundAlerts !== undefined ? parsed.soundAlerts : DEFAULT_SETTINGS.soundAlerts,
          minAlertSeverity: parsed.minAlertSeverity || DEFAULT_SETTINGS.minAlertSeverity,
          toastDurationSec: parsed.toastDurationSec || DEFAULT_SETTINGS.toastDurationSec,
          compactMode: !!parsed.compactMode,
        };
      }
    } catch (e) {
      console.warn('Failed to load saved settings, using defaults', e);
    }
    const legacyTheme = localStorage.getItem('rescuehive_theme');
    return {
      ...DEFAULT_SETTINGS,
      theme: legacyTheme === 'light' || legacyTheme === 'dark' ? legacyTheme : DEFAULT_SETTINGS.theme,
    };
  });

  const [systemSettings, setSystemSettings] = useState(DEFAULT_SYSTEM_SETTINGS);
  const [systemSettingsLoading, setSystemSettingsLoading] = useState(false);

  const refreshSystemSettings = useCallback(async () => {
    if (!isAuthenticated) return null;
    setSystemSettingsLoading(true);
    try {
      const data = await getSystemSettings();
      setSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...data });
      return data;
    } catch (err) {
      console.warn('Failed to load system settings:', err);
      return null;
    } finally {
      setSystemSettingsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshSystemSettings();
    } else {
      setSystemSettings(DEFAULT_SYSTEM_SETTINGS);
    }
  }, [isAuthenticated, refreshSystemSettings]);

  const saveSystemSettings = useCallback(async (patch) => {
    const updated = await apiUpdateSystemSettings(patch);
    setSystemSettings((prev) => ({ ...prev, ...updated }));
    return updated;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    localStorage.setItem('rescuehive_theme', settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (settings.compactMode) {
      document.body.classList.add('compact-mode');
    } else {
      document.body.classList.remove('compact-mode');
    }
  }, [settings.compactMode]);

  const saveSettings = useCallback((newSettings) => {
    setSettings((prev) => {
      const merged = typeof newSettings === 'function' ? newSettings(prev) : { ...prev, ...newSettings };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch (err) {
        console.error('Failed to persist settings:', err);
      }
      return merged;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    saveSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, [saveSettings]);

  const playAlertSound = useCallback((severity = 'MEDIUM') => {
    if (!settings.soundAlerts || typeof window === 'undefined') return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (severity === 'CRITICAL' || severity === 'HIGH') {
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } else {
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      }
    } catch {
      // Audio playback blocked prior to interaction
    }
  }, [settings.soundAlerts]);

  const formatArea = useCallback((sqMeters) => {
    const val = typeof sqMeters === 'number' ? sqMeters : parseFloat(sqMeters) || 0;
    if (settings.units === 'imperial') {
      const sqFt = Math.round(val * 10.7639);
      return `${sqFt.toLocaleString()} sq ft`;
    }
    return `${val.toLocaleString()} m²`;
  }, [settings.units]);

  const formatSpeed = useCallback((mps) => {
    const val = typeof mps === 'number' ? mps : parseFloat(mps) || 0;
    if (settings.units === 'imperial') {
      const mph = (val * 2.23694).toFixed(1);
      return `${mph} mph`;
    }
    return `${val.toFixed(1)} m/s`;
  }, [settings.units]);

  const formatDistance = useCallback((meters) => {
    const val = typeof meters === 'number' ? meters : parseFloat(meters) || 0;
    if (settings.units === 'imperial') {
      const feet = (val * 3.28084).toFixed(1);
      return `${feet} ft`;
    }
    return `${val.toFixed(1)} m`;
  }, [settings.units]);

  const formatTemperature = useCallback((celsius) => {
    const val = typeof celsius === 'number' ? celsius : parseFloat(celsius) || 36.5;
    if (settings.units === 'imperial') {
      const fahrenheit = ((val * 9) / 5 + 32).toFixed(1);
      return `${fahrenheit} °F`;
    }
    return `${val.toFixed(1)} °C`;
  }, [settings.units]);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        saveSettings,
        toggleTheme,
        theme: settings.theme,
        systemSettings,
        systemSettingsLoading,
        refreshSystemSettings,
        saveSystemSettings,
        playAlertSound,
        formatArea,
        formatSpeed,
        formatDistance,
        formatTemperature,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
