import api from './client.js';

export async function getSystemSettings() {
  return api.get('/settings');
}

export async function updateSystemSettings(payload) {
  return api.patch('/settings', payload);
}

export async function getSystemHealth() {
  return api.get('/settings/health');
}
