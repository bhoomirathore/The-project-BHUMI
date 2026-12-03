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
};

export default registrarService;
