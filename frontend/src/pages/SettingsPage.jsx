import React, { useState, useEffect } from 'react';
import {
  Sliders,
  User,
  Lock,
  Cpu,
  Bot,
  Sparkles,
  Bell,
  Activity,
  Check,
  AlertCircle,
  RefreshCw,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useMission } from '../context/MissionContext';
import { getSystemHealth } from '../services/api/settingsApi';
import { getAiStatus } from '../services/api/aiApi';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/ui/Button';

const CATEGORIES = [
  { id: 'general', label: 'General', icon: Sliders },
  { id: 'profile', label: 'Profile & Security', icon: User },
  { id: 'simulation', label: 'Simulation', icon: Cpu },
  { id: 'robots', label: 'Robot Configuration', icon: Bot },
  { id: 'ai', label: 'AI Models', icon: Sparkles },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'health', label: 'System Health', icon: Activity },
];

export function SettingsPage() {
  const {
    settings,
    saveSettings,
    systemSettings,
    saveSystemSettings,
    playAlertSound,
  } = useSettings();
  const { user, isAdmin, isCommander, updateProfile, changePassword } = useAuth();
  const { addNotification, simulatorStatus, triggerSimulatorSync, actionLoading } = useMission();

  const [activeTab, setActiveTab] = useState('general');

  // Local workstation preferences (General + Notifications)
  const [localForm, setLocalForm] = useState({
    theme: settings.theme || 'dark',
    compactMode: !!settings.compactMode,
    units: settings.units || 'metric',
    refreshRate: Number(settings.refreshRate || 8),
    soundAlerts: settings.soundAlerts !== false,
    minAlertSeverity: settings.minAlertSeverity || 'MEDIUM',
    toastDurationSec: Number(settings.toastDurationSec || 5),
  });

  // Profile & Password state
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // Backend system settings form (Simulation + Robots + AI)
  const [sysForm, setSysForm] = useState({ ...systemSettings });

  // Status & feedback states
  const [savingSection, setSavingSection] = useState(null);
  const [sectionError, setSectionError] = useState('');
  const [sectionSuccess, setSectionSuccess] = useState('');

  // Live diagnostics state
  const [ollamaTest, setOllamaTest] = useState(null);
  const [testingOllama, setTestingOllama] = useState(false);
  const [healthData, setHealthData] = useState(null);
  const [loadingHealth, setLoadingHealth] = useState(false);

  useEffect(() => {
    setLocalForm({
      theme: settings.theme || 'dark',
      compactMode: !!settings.compactMode,
      units: settings.units || 'metric',
      refreshRate: Number(settings.refreshRate || 8),
      soundAlerts: settings.soundAlerts !== false,
      minAlertSeverity: settings.minAlertSeverity || 'MEDIUM',
      toastDurationSec: Number(settings.toastDurationSec || 5),
    });
  }, [settings]);

  useEffect(() => {
    if (user?.name) setDisplayName(user.name);
  }, [user]);

  useEffect(() => {
    setSysForm({ ...systemSettings });
  }, [systemSettings]);

  const clearFeedback = () => {
    setSectionError('');
    setSectionSuccess('');
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    clearFeedback();
    if (tabId === 'health') {
      loadHealth();
    } else if (tabId === 'ai' && !ollamaTest) {
      handleTestOllama();
    }
  };

  const loadHealth = async () => {
    setLoadingHealth(true);
    try {
      const data = await getSystemHealth();
      setHealthData(data);
    } catch (err) {
      setSectionError(err.message || 'Failed to load system health.');
    } finally {
      setLoadingHealth(false);
    }
  };

  const handleTestOllama = async () => {
    setTestingOllama(true);
    try {
      const res = await getAiStatus();
      setOllamaTest(res);
    } catch (err) {
      setOllamaTest({
        available: false,
        model_ready: false,
        message: err.message || 'Unable to reach AI service.',
        installed_models: [],
      });
    } finally {
      setTestingOllama(false);
    }
  };

  // Save General or Notifications (workstation preferences)
  const handleSaveLocal = (sectionLabel) => {
    clearFeedback();
    saveSettings({
      theme: localForm.theme,
      compactMode: localForm.compactMode,
      units: localForm.units,
      refreshRate: Number(localForm.refreshRate),
      soundAlerts: localForm.soundAlerts,
      minAlertSeverity: localForm.minAlertSeverity,
      toastDurationSec: Number(localForm.toastDurationSec),
    });
    setSectionSuccess(`${sectionLabel} settings saved.`);
    addNotification(`${sectionLabel} preferences updated`, 'success');
  };

  // Save Profile Name
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    clearFeedback();
    const cleaned = displayName.trim();
    if (cleaned.length < 2) {
      setSectionError('Display name must be at least 2 characters.');
      return;
    }
    setSavingSection('profile');
    try {
      await updateProfile({ name: cleaned });
      setSectionSuccess('Profile updated.');
      addNotification('Display name updated', 'success');
    } catch (err) {
      setSectionError(err.message || 'Failed to update profile.');
    } finally {
      setSavingSection(null);
    }
  };

  // Change Password
  const handleChangePassword = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!passwordForm.currentPassword) {
      setSectionError('Enter your current password.');
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      setSectionError('New password must be at least 6 characters.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setSectionError('New password and confirmation do not match.');
      return;
    }
    setSavingSection('password');
    try {
      await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSectionSuccess('Password updated successfully.');
      addNotification('Password updated', 'success');
    } catch (err) {
      setSectionError(err.message || 'Failed to update password.');
    } finally {
      setSavingSection(null);
    }
  };

  // Save Simulation Settings
  const handleSaveSimulation = async (e) => {
    e.preventDefault();
    clearFeedback();
    const bridgeUrl = (sysForm.simulator_bridge_url || '').trim();
    const pollSec = Number(sysForm.simulator_poll_interval_sec);
    const staleSec = Number(sysForm.simulator_stale_timeout_sec);

    if (isAdmin && !/^(https?|wss?):\/\/.+/.test(bridgeUrl)) {
      setSectionError('Bridge URL must start with http://, https://, ws://, or wss://');
      return;
    }
    if (isAdmin && (Number.isNaN(pollSec) || pollSec < 1 || pollSec > 60)) {
      setSectionError('Poll interval must be between 1 and 60 seconds.');
      return;
    }
    if (isAdmin && (Number.isNaN(staleSec) || staleSec < 5 || staleSec > 300)) {
      setSectionError('Stale timeout must be between 5 and 300 seconds.');
      return;
    }

    const patch = {
      simulator_sync_enabled: !!sysForm.simulator_sync_enabled,
      telemetry_ingest_enabled: !!sysForm.telemetry_ingest_enabled,
      sync_mission_coverage: !!sysForm.sync_mission_coverage,
    };
    if (isAdmin) {
      patch.simulator_adapter = sysForm.simulator_adapter;
      patch.simulator_bridge_url = bridgeUrl;
      patch.simulator_poll_interval_sec = pollSec;
      patch.simulator_stale_timeout_sec = staleSec;
    }

    setSavingSection('simulation');
    try {
      await saveSystemSettings(patch);
      setSectionSuccess('Simulation settings saved.');
      addNotification('Simulation configuration saved', 'success');
    } catch (err) {
      setSectionError(err.message || 'Failed to save simulation settings.');
    } finally {
      setSavingSection(null);
    }
  };

  // Save Robot Configuration
  const handleSaveRobots = async (e) => {
    e.preventDefault();
    clearFeedback();
    const timeout = Number(sysForm.robot_heartbeat_timeout_sec);
    const warn = Number(sysForm.battery_warning_threshold);
    const crit = Number(sysForm.battery_critical_threshold);

    if (Number.isNaN(timeout) || timeout < 10 || timeout > 3600) {
      setSectionError('Heartbeat timeout must be between 10 and 3600 seconds.');
      return;
    }
    if (Number.isNaN(warn) || warn < 10 || warn > 80) {
      setSectionError('Warning threshold must be between 10% and 80%.');
      return;
    }
    if (Number.isNaN(crit) || crit < 5 || crit > 50) {
      setSectionError('Critical threshold must be between 5% and 50%.');
      return;
    }
    if (crit >= warn) {
      setSectionError('Critical battery threshold must be lower than warning threshold.');
      return;
    }

    setSavingSection('robots');
    try {
      await saveSystemSettings({
        robot_heartbeat_timeout_sec: timeout,
        auto_offline_on_timeout: !!sysForm.auto_offline_on_timeout,
        battery_warning_threshold: warn,
        battery_critical_threshold: crit,
      });
      setSectionSuccess('Robot configuration saved.');
      addNotification('Robot thresholds saved', 'success');
    } catch (err) {
      setSectionError(err.message || 'Failed to save robot configuration.');
    } finally {
      setSavingSection(null);
    }
  };

  // Save AI Model Settings
  const handleSaveAi = async (e) => {
    e.preventDefault();
    clearFeedback();
    const ollamaUrl = (sysForm.ollama_base_url || '').trim().replace(/\/+$/, '');
    const modelName = (sysForm.ollama_vision_model || '').trim();
    const timeout = Number(sysForm.ai_analysis_timeout_sec);
    const minConf = Number(sysForm.ai_min_confidence);

    if (!/^https?:\/\/.+/.test(ollamaUrl)) {
      setSectionError('Ollama server URL must start with http:// or https://');
      return;
    }
    if (!modelName) {
      setSectionError('Vision model name is required.');
      return;
    }
    if (Number.isNaN(timeout) || timeout < 15 || timeout > 300) {
      setSectionError('Analysis timeout must be between 15 and 300 seconds.');
      return;
    }
    if (Number.isNaN(minConf) || minConf < 0 || minConf > 0.95) {
      setSectionError('Minimum confidence must be between 0.00 and 0.95.');
      return;
    }

    setSavingSection('ai');
    try {
      await saveSystemSettings({
        ollama_base_url: ollamaUrl,
        ollama_vision_model: modelName,
        ai_analysis_timeout_sec: timeout,
        ai_min_confidence: minConf,
      });
      setSectionSuccess('AI model settings saved.');
      addNotification('AI model configuration saved', 'success');
      handleTestOllama();
    } catch (err) {
      setSectionError(err.message || 'Failed to save AI settings.');
    } finally {
      setSavingSection(null);
    }
  };

  const installedModels = ollamaTest?.installed_models || [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="Settings"
        subtitle="Configure platform preferences, security, simulation bridge, robots, AI models, and diagnostics"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Category Navigation */}
        <nav className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleTabChange(cat.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors border text-left ${
                  isActive
                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                    : 'bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Settings Panel */}
        <div className="lg:col-span-9 space-y-5">
          {sectionError && (
            <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center gap-2 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{sectionError}</span>
            </div>
          )}

          {sectionSuccess && (
            <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center gap-2 text-xs">
              <Check className="w-4 h-4 shrink-0" />
              <span>{sectionSuccess}</span>
            </div>
          )}

          {/* 1. GENERAL */}
          {activeTab === 'general' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">General Preferences</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Appearance, layout density, measurement units, and data polling frequency for this browser.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setLocalForm({ ...localForm, theme: 'dark' })}
                  className={`p-4 rounded-xl border-2 text-left flex items-start gap-3 transition-colors ${
                    localForm.theme === 'dark'
                      ? 'border-cyan-500 bg-cyan-500/5 dark:bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="p-2 rounded-lg bg-slate-900 text-amber-400 border border-slate-800">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">Dark Theme</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Low-glare dark navy palette</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setLocalForm({ ...localForm, theme: 'light' })}
                  className={`p-4 rounded-xl border-2 text-left flex items-start gap-3 transition-colors ${
                    localForm.theme === 'light'
                      ? 'border-cyan-500 bg-cyan-500/5 dark:bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="p-2 rounded-lg bg-amber-50 text-amber-600 border border-amber-200">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">Light Theme</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">High-contrast daylight view</div>
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Measurement Units
                  </label>
                  <select
                    value={localForm.units}
                    onChange={(e) => setLocalForm({ ...localForm, units: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="metric">Metric (m, m², m/s, °C)</option>
                    <option value="imperial">Imperial (ft, sq ft, mph, °F)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Telemetry Auto-Refresh Interval
                  </label>
                  <select
                    value={localForm.refreshRate}
                    onChange={(e) => setLocalForm({ ...localForm, refreshRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value={5}>5 seconds</option>
                    <option value={8}>8 seconds (Default)</option>
                    <option value={15}>15 seconds</option>
                    <option value={30}>30 seconds</option>
                  </select>
                </div>
              </div>

              <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between text-xs cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">Compact Layout</div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">Use tighter spacing across cards and panels</div>
                </div>
                <input
                  type="checkbox"
                  checked={localForm.compactMode}
                  onChange={(e) => setLocalForm({ ...localForm, compactMode: e.target.checked })}
                  className="w-4 h-4 accent-cyan-500 rounded"
                />
              </label>

              <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                <Button size="sm" onClick={() => handleSaveLocal('General')} className="text-xs">
                  Save General Settings
                </Button>
              </div>
            </div>
          )}

          {/* 2. PROFILE & SECURITY */}
          {activeTab === 'profile' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">Account Profile</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Update your display name. Role and email are managed by administrators.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 text-xs font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {user?.role?.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400 block mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={user?.email || ''}
                      disabled
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button type="submit" size="sm" disabled={savingSection === 'profile'} className="text-xs">
                    {savingSection === 'profile' ? 'Saving...' : 'Save Profile'}
                  </Button>
                </div>
              </form>

              <form
                onSubmit={handleChangePassword}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-4"
              >
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Change Password</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Requires your current password and a new password of at least 6 characters.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button type="submit" size="sm" disabled={savingSection === 'password'} className="text-xs">
                    {savingSection === 'password' ? 'Updating...' : 'Update Password'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* 3. SIMULATION (Simulator-agnostic) */}
          {activeTab === 'simulation' && (
            <form
              onSubmit={handleSaveSimulation}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">Simulation & Telemetry Bridge</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Simulator-agnostic bridge configuration supporting Gazebo / ROS 2, Webots, or generic REST robotics telemetry.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!!actionLoading?.sim_sync}
                  onClick={async () => {
                    clearFeedback();
                    try {
                      const res = await triggerSimulatorSync();
                      if (res?.connected) {
                        setSectionSuccess(`Simulator synced (${res.status}).`);
                      } else {
                        setSectionError(res?.last_error || `Simulator status: ${res?.status || 'OFFLINE'}`);
                      }
                    } catch (err) {
                      setSectionError(err.message || 'Failed to sync simulator.');
                    }
                  }}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${actionLoading?.sim_sync ? 'animate-spin' : ''}`} />
                  {actionLoading?.sim_sync ? 'Syncing...' : 'Sync Now'}
                </Button>
              </div>

              {/* Live Bridge Connection Card */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Bridge Connection Status
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      simulatorStatus?.status === 'CONNECTED'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : simulatorStatus?.status === 'STALE' || simulatorStatus?.status === 'RECONNECTING'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {simulatorStatus?.status || 'UNKNOWN'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                  <span>
                    Target: {simulatorStatus?.base_url || sysForm.simulator_bridge_url}
                  </span>
                  {simulatorStatus?.telemetry?.frames_processed !== undefined && (
                    <span className="tabular-nums">
                      Frame #{simulatorStatus.telemetry.frames_processed} • Updated{' '}
                      {simulatorStatus.last_remote_updated
                        ? new Date(simulatorStatus.last_remote_updated).toLocaleTimeString()
                        : '—'}
                    </span>
                  )}
                </div>
                {simulatorStatus?.last_error && (
                  <p className="text-rose-500 pt-0.5">{simulatorStatus.last_error}</p>
                )}
              </div>

              {!isCommander && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Read-only: Requires Incident Commander or Administrator permissions.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Simulator Adapter {!isAdmin && <span className="text-slate-400">(Admin only)</span>}
                  </label>
                  <select
                    value={sysForm.simulator_adapter}
                    disabled={!isAdmin}
                    onChange={(e) => setSysForm({ ...sysForm, simulator_adapter: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  >
                    <option value="ROS2_GAZEBO">ROS 2 / Gazebo Bridge</option>
                    <option value="REST_BRIDGE">Generic REST Telemetry Bridge</option>
                    <option value="WEBOTS">Webots External Bridge</option>
                    <option value="DISABLED">Disabled (Manual / Hardware Only)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Remote Simulator Base URL {!isAdmin && <span className="text-slate-400">(Admin only)</span>}
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={sysForm.simulator_bridge_url}
                    onChange={(e) => setSysForm({ ...sysForm, simulator_bridge_url: e.target.value })}
                    placeholder="http://localhost:9000 or http://<tailscale-ip>:8000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Backend Poll Interval (sec) {!isAdmin && <span className="text-slate-400">(Admin only)</span>}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    disabled={!isAdmin}
                    value={sysForm.simulator_poll_interval_sec ?? 3}
                    onChange={(e) => setSysForm({ ...sysForm, simulator_poll_interval_sec: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Stale Data Timeout (sec) {!isAdmin && <span className="text-slate-400">(Admin only)</span>}
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="300"
                    disabled={!isAdmin}
                    value={sysForm.simulator_stale_timeout_sec ?? 15}
                    onChange={(e) => setSysForm({ ...sysForm, simulator_stale_timeout_sec: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">Auto-Sync Remote Bridge</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Continuously fetch /status.json and /latest_detection.jpg via backend service
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!isCommander}
                    checked={!!sysForm.simulator_sync_enabled}
                    onChange={(e) => setSysForm({ ...sysForm, simulator_sync_enabled: e.target.checked })}
                    className="w-4 h-4 accent-cyan-500 rounded disabled:opacity-50"
                  />
                </label>

                <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">Enable Telemetry Ingestion</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Accept live pose, battery, and coverage updates in backend storage
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!isCommander}
                    checked={!!sysForm.telemetry_ingest_enabled}
                    onChange={(e) => setSysForm({ ...sysForm, telemetry_ingest_enabled: e.target.checked })}
                    className="w-4 h-4 accent-cyan-500 rounded disabled:opacity-50"
                  />
                </label>

                <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">Auto-Sync Mission Coverage</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Automatically update assigned mission explored area when robots report coverage
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!isCommander}
                    checked={!!sysForm.sync_mission_coverage}
                    onChange={(e) => setSysForm({ ...sysForm, sync_mission_coverage: e.target.checked })}
                    className="w-4 h-4 accent-cyan-500 rounded disabled:opacity-50"
                  />
                </label>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-cyan-500" />
                    Direct World Controls & Bidirectional ROS 2 Commands
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-medium">
                    Not Supported
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  Starting, pausing, or resetting the remote Gazebo simulation or sending ROS 2 velocity commands from the browser is not supported by the read-only monitoring endpoints (/status.json and /latest_detection.jpg).
                </p>
              </div>

              {isCommander && (
                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button type="submit" size="sm" disabled={savingSection === 'simulation'} className="text-xs">
                    {savingSection === 'simulation' ? 'Saving...' : 'Save Simulation Settings'}
                  </Button>
                </div>
              )}
            </form>
          )}

          {/* 4. ROBOT CONFIGURATION */}
          {activeTab === 'robots' && (
            <form
              onSubmit={handleSaveRobots}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-5"
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Robot Configuration</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure fleet heartbeat timeouts and battery thresholds used for UI status colors and automated alerts.
                </p>
              </div>

              {!isCommander && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Read-only: Requires Incident Commander or Administrator permissions.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Heartbeat Timeout (sec)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="3600"
                    disabled={!isCommander}
                    value={sysForm.robot_heartbeat_timeout_sec}
                    onChange={(e) => setSysForm({ ...sysForm, robot_heartbeat_timeout_sec: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Battery Warning (%)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="80"
                    disabled={!isCommander}
                    value={sysForm.battery_warning_threshold}
                    onChange={(e) => setSysForm({ ...sysForm, battery_warning_threshold: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Battery Critical (%)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="50"
                    disabled={!isCommander}
                    value={sysForm.battery_critical_threshold}
                    onChange={(e) => setSysForm({ ...sysForm, battery_critical_threshold: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between text-xs cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">Auto-Mark Offline on Heartbeat Timeout</div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically set robots to Offline/Disconnected if no telemetry arrives within the timeout window
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!isCommander}
                  checked={!!sysForm.auto_offline_on_timeout}
                  onChange={(e) => setSysForm({ ...sysForm, auto_offline_on_timeout: e.target.checked })}
                  className="w-4 h-4 accent-cyan-500 rounded disabled:opacity-50"
                />
              </label>

              {isCommander && (
                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button type="submit" size="sm" disabled={savingSection === 'robots'} className="text-xs">
                    {savingSection === 'robots' ? 'Saving...' : 'Save Robot Settings'}
                  </Button>
                </div>
              )}
            </form>
          )}

          {/* 5. AI MODELS */}
          {activeTab === 'ai' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveAi}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">Ollama Vision Model</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Controls local multimodal scene analysis on the Detections page.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleTestOllama}
                    disabled={testingOllama}
                    className="gap-1.5 text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingOllama ? 'animate-spin' : ''}`} />
                    Test Ollama
                  </Button>
                </div>

                {!isAdmin && (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Read-only: Only Administrators can modify AI model settings.</span>
                  </div>
                )}

                {ollamaTest && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      ollamaTest.available && ollamaTest.model_ready
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <span>{ollamaTest.message}</span>
                    {installedModels.length > 0 && (
                      <span className="text-[11px] shrink-0">
                        {installedModels.length} model(s) installed
                      </span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Ollama Server URL
                    </label>
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={sysForm.ollama_base_url}
                      onChange={(e) => setSysForm({ ...sysForm, ollama_base_url: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Vision Model Tag
                    </label>
                    {installedModels.length > 0 ? (
                      <select
                        disabled={!isAdmin}
                        value={
                          installedModels.includes(sysForm.ollama_vision_model)
                            ? sysForm.ollama_vision_model
                            : '__custom__'
                        }
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') {
                            setSysForm({ ...sysForm, ollama_vision_model: e.target.value });
                          }
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500 mb-2"
                      >
                        {installedModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                        {!installedModels.includes(sysForm.ollama_vision_model) && (
                          <option value="__custom__">Custom: {sysForm.ollama_vision_model}</option>
                        )}
                      </select>
                    ) : null}
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={sysForm.ollama_vision_model}
                      onChange={(e) => setSysForm({ ...sysForm, ollama_vision_model: e.target.value })}
                      placeholder="e.g. gemma3:4b"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Inference Timeout (sec)
                    </label>
                    <input
                      type="number"
                      min="15"
                      max="300"
                      disabled={!isAdmin}
                      value={sysForm.ai_analysis_timeout_sec}
                      onChange={(e) => setSysForm({ ...sysForm, ai_analysis_timeout_sec: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                      Minimum Confidence Filter (0.00 – 0.95)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="0.95"
                      step="0.05"
                      disabled={!isAdmin}
                      value={sysForm.ai_min_confidence}
                      onChange={(e) => setSysForm({ ...sysForm, ai_min_confidence: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                    <Button type="submit" size="sm" disabled={savingSection === 'ai'} className="text-xs">
                      {savingSection === 'ai' ? 'Saving...' : 'Save AI Settings'}
                    </Button>
                  </div>
                )}
              </form>

              {/* YOLO Object Detection — Unsupported Indicator */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">YOLO Object Detection</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 text-xs font-medium">
                    Not Supported
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Real-time YOLO bounding-box inference and model weight management are not active in this backend. Image detections currently run through Ollama vision analysis.
                </p>
              </div>
            </div>
          )}

          {/* 6. NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Notification Preferences</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure audio chimes and automatic in-app alert popups when new alerts arrive.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    {localForm.soundAlerts ? (
                      <Volume2 className="w-4 h-4 text-cyan-500" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    )}
                    <span>Sound Alerts</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Play WebAudio chimes for alerts and notifications
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {localForm.soundAlerts && (
                    <button
                      type="button"
                      onClick={() => playAlertSound('HIGH')}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-xs"
                    >
                      Test Sound
                    </button>
                  )}
                  <input
                    type="checkbox"
                    checked={localForm.soundAlerts}
                    onChange={(e) => setLocalForm({ ...localForm, soundAlerts: e.target.checked })}
                    className="w-4 h-4 accent-cyan-500 rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Minimum Alert Severity for Popups
                  </label>
                  <select
                    value={localForm.minAlertSeverity}
                    onChange={(e) => setLocalForm({ ...localForm, minAlertSeverity: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="LOW">Low and above</option>
                    <option value="MEDIUM">Medium and above</option>
                    <option value="HIGH">High and Critical only</option>
                    <option value="CRITICAL">Critical only</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 font-medium block mb-1.5">
                    Toast Display Duration
                  </label>
                  <select
                    value={localForm.toastDurationSec}
                    onChange={(e) => setLocalForm({ ...localForm, toastDurationSec: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value={3}>3 seconds</option>
                    <option value={5}>5 seconds (Default)</option>
                    <option value={8}>8 seconds</option>
                    <option value={12}>12 seconds</option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">External Channels (Email / SMS / Webhooks)</div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">Only in-app toasts and browser audio alerts are active.</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-medium shrink-0">
                  Not Supported
                </span>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                <Button size="sm" onClick={() => handleSaveLocal('Notifications')} className="text-xs">
                  Save Notification Settings
                </Button>
              </div>
            </div>
          )}

          {/* 7. SYSTEM HEALTH */}
          {activeTab === 'health' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">System Health</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Live backend, database, storage, and AI runtime status.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={loadHealth}
                  disabled={loadingHealth}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>

              {loadingHealth && !healthData ? (
                <div className="py-8 text-center text-xs text-slate-400">Checking system diagnostics...</div>
              ) : healthData ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  <div className="p-3.5 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">API Server</span>
                    <span className="font-semibold text-emerald-500 uppercase">{healthData.api_status}</span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">PostgreSQL Database</span>
                    <span className={`font-semibold ${healthData.database_status === 'healthy' ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {healthData.database_status} ({healthData.database_latency_ms} ms)
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Upload Storage</span>
                    <span className={`font-semibold ${healthData.upload_dir_writable ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {healthData.upload_dir_writable ? 'Writable' : 'Read-only'}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center gap-3">
                    <span className="text-slate-500 dark:text-slate-400">Ollama Vision AI</span>
                    <span
                      className={`font-semibold text-right ${
                        healthData.ollama_available && healthData.ollama_model_ready
                          ? 'text-emerald-500'
                          : 'text-amber-500'
                      }`}
                    >
                      {healthData.ollama_available && healthData.ollama_model_ready
                        ? `Ready (${healthData.ollama_model})`
                        : healthData.ollama_available
                        ? `Model missing (${healthData.ollama_model})`
                        : 'Offline'}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center gap-3">
                    <span className="text-slate-500 dark:text-slate-400">Simulation Bridge</span>
                    <span
                      className={`font-semibold text-right ${
                        healthData.simulator_connected
                          ? 'text-emerald-500'
                          : healthData.simulator_status === 'STALE' || healthData.simulator_status === 'RECONNECTING'
                          ? 'text-amber-500'
                          : 'text-slate-500'
                      }`}
                    >
                      {healthData.simulator_status} ({healthData.simulator_adapter})
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Simulator Endpoint</span>
                    <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {healthData.simulator_bridge_url || '—'}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Fleet & Missions</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {healthData.online_robot_count} / {healthData.robot_count} robots online • {healthData.mission_count} missions
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">API Base URL</span>
                    <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-400">
                  Click Refresh to load system diagnostics.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
