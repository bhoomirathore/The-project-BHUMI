// Blockchain Registry Service
// Communicates with Backend /api/registry/* for final preview, anchoring, and status polling.

import apiClient from '../api/client';

const EXPLORER_BY_CHAIN = {
  1: 'https://etherscan.io/tx/',
  11155111: 'https://sepolia.etherscan.io/tx/',
  137: 'https://polygonscan.com/tx/',
  80002: 'https://amoy.polygonscan.com/tx/',
};

export const registryService = {
  async getFinalPreview(appointmentId) {
    const res = await apiClient.get(
      `/registry/preview/${encodeURIComponent(appointmentId)}`
    );
    return res?.data || res;
  },

  async anchorMutation(appointmentId, payload = {}) {
    const res = await apiClient.post(
      `/registry/anchor/${encodeURIComponent(appointmentId)}`,
      payload
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bhumi:transfer-completed', { detail: { appointmentId } }));
      try { localStorage.setItem('bhumi_last_transfer_at', String(Date.now())); } catch {}
    }
    return res?.data || res;
  },

  async getAnchorStatus(appointmentId) {
    const res = await apiClient.get(
      `/registry/anchor/${encodeURIComponent(appointmentId)}/status`
    );
    return res?.data || res;
  },

  getExplorerUrl(txHash, chainId = 11155111) {
    if (!txHash) return null;
    const base = EXPLORER_BY_CHAIN[Number(chainId)] || EXPLORER_BY_CHAIN[11155111];
    return `${base}${txHash}`;
  },
};

export default registryService;
