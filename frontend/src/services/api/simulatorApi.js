import api, { getStoredToken } from './client.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export async function getSimulatorStatus() {
  return api.get('/simulator/status');
}

export async function syncSimulatorNow() {
  return api.post('/simulator/sync', {});
}

export async function fetchSimulatorLatestImageBlob() {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE_URL}/simulator/latest-image?t=${Date.now()}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Image unavailable (${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
