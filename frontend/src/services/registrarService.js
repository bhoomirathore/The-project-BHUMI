// Registrar Service
// Communicates with Backend /api/registrar/* endpoints for Sub-Registrar officials.

import apiClient from '../api/client';

export const registrarService = {
  async getQueue({ status, office } = {}) {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (office) params.append('office', office);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await apiClient.get(`/registrar/appointments${qs}`);
    return res?.data?.appointments || [];
  },

  async getParcels() {
    const res = await apiClient.get('/registrar/parcels', {
      cache: 'no-store',
    });
    return res?.data?.parcels || [];
  },

  async getAppointmentDocuments(appointmentId) {
    const res = await apiClient.get(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/documents`
    );
    return res?.data?.documents || [];
  },

  async verifyIdentity(
    appointmentId,
    { offlinePresenceVerified = true, ekycVerified = true, docsVerified = true, remarks } = {}
  ) {
    const res = await apiClient.patch(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/verify-identity`,
      { offlinePresenceVerified, ekycVerified, docsVerified, remarks }
    );
    return res?.data || res;
  },

  async initiateTransfer(
    appointmentId,
    {
      livePhoto,
      sellerSignatureHash,
      buyerSignatureHash,
      witnessSignatureHash,
      mapAndChaturSeemaVerified = true,
      remarks,
    } = {}
  ) {
    const endpoint = `/registrar/appointments/${encodeURIComponent(appointmentId)}/initiate-transfer`;
    if (livePhoto instanceof File || livePhoto instanceof Blob) {
      const formData = new FormData();
      formData.append('livePhoto', livePhoto);
      if (sellerSignatureHash) formData.append('sellerSignatureHash', sellerSignatureHash);
      if (buyerSignatureHash) formData.append('buyerSignatureHash', buyerSignatureHash);
      if (witnessSignatureHash) formData.append('witnessSignatureHash', witnessSignatureHash);
      formData.append('mapAndChaturSeemaVerified', String(mapAndChaturSeemaVerified));
      if (remarks) formData.append('remarks', remarks);
      const res = await apiClient.postForm(endpoint, formData);
      return res?.data || res;
    }

    const res = await apiClient.post(endpoint, {
      sellerSignatureHash,
      buyerSignatureHash,
      witnessSignatureHash,
      mapAndChaturSeemaVerified,
      remarks,
    });
    return res?.data || res;
  },

  async generateKhasraAndApprove(appointmentId, payload = {}) {
    const res = await apiClient.post(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/generate-khasra`,
      payload
    );
    return res?.data || res;
  },

  async rejectAppointment(appointmentId, remarks) {
    const res = await apiClient.patch(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/reject`,
      { remarks }
    );
    return res?.data || res;
  },

  async returnToStage(appointmentId, targetStage, remarks) {
    const res = await apiClient.patch(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/return-stage`,
      { targetStage, remarks }
    );
    return res?.data || res;
  },

  async uploadBiometric(appointmentId, file, documentType) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    const res = await apiClient.postForm(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/biometrics`,
      formData
    );
    return res?.data?.document || res;
  },

  async removeBiometric(appointmentId, documentType) {
    const res = await apiClient.delete(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/biometrics/${encodeURIComponent(documentType)}`
    );
    return res?.data || res;
  },

  async uploadPaymentReceipt(appointmentId, file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.postForm(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/payment-receipt`,
      formData
    );
    return res?.data || res;
  },

  async confirmPayment(appointmentId) {
    const res = await apiClient.post(
      `/registrar/appointments/${encodeURIComponent(appointmentId)}/confirm-payment`,
      {}
    );
    return res?.data || res;
  },

  async anchorRegistry(appointmentId) {
    const res = await apiClient.post(
      `/registry/anchor/${encodeURIComponent(appointmentId)}`,
      {}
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

  async getAnchorTxData(appointmentId) {
    const res = await apiClient.get(
      `/registry/anchor/${encodeURIComponent(appointmentId)}/tx-data`
    );
    return res?.data || res;
  },

  async confirmExternalAnchor(appointmentId, payload) {
    const res = await apiClient.post(
      `/registry/anchor/${encodeURIComponent(appointmentId)}/confirm`,
      payload
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bhumi:transfer-completed', { detail: { appointmentId } }));
      try { localStorage.setItem('bhumi_last_transfer_at', String(Date.now())); } catch {}
    }
    return res?.data || res;
  },

  async grantRelayerRole(address) {
    const res = await apiClient.post('/registry/grant-relayer', { address });
    return res?.data || res;
  },

  async previewDocument(docId) {
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
    let token = null;
    try {
      const session = sessionStorage.getItem('bhumi_session');
      if (session) {
        token = JSON.parse(session)?.token || null;
      }
    } catch {
      token = null;
    }

    const response = await fetch(
      `${baseUrl}/registrar/documents/${encodeURIComponent(docId)}/preview`,
      {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );

    if (!response.ok) {
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      const err = new Error(
        payload?.message || `Document preview failed (HTTP ${response.status})`
      );
      err.status = response.status;
      err.code = payload?.code || null;
      err.data = payload?.data || null;
      throw err;
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    return {
      verified: true,
      objectUrl,
      mimeType: response.headers.get('content-type') || blob.type || 'application/octet-stream',
      storedHash: response.headers.get('x-document-hash') || null,
    };
  },
};

export default registrarService;
