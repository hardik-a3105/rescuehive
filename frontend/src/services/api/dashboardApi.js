/**
 * Dashboard API — aggregated summary from backend
 */
import api from './client.js';

export async function getDashboardSummary(missionId = null) {
  return api.get('/dashboard/summary', {
    params: missionId ? { mission_id: missionId } : undefined,
  });
}
