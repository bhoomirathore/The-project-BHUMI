// Verification Service (Registrar / Authority Actions)

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';

export const verificationService = {
  async approveApplication(applicationId, checklist) {
    if (isMockMode()) {
      return await mockStore.approveStage6(applicationId, checklist);
    }
    return await apiClient.post(`/authority/applications/${encodeURIComponent(applicationId)}/approve`, {
      checklist,
    });
  },

  async rejectApplication(applicationId, reason, comments) {
    if (isMockMode()) {
      return await mockStore.rejectApplication(applicationId, reason, comments);
    }
    return await apiClient.post(`/authority/applications/${encodeURIComponent(applicationId)}/reject`, {
      reason,
      comments,
    });
  },

  async requestResubmission(applicationId, remarks) {
    if (isMockMode()) {
      return await mockStore.requestResubmission(applicationId, remarks);
    }
    return await apiClient.post(`/authority/applications/${encodeURIComponent(applicationId)}/resubmit`, {
      remarks,
    });
  },

  async advanceFromSubmitted(applicationId) {
    return await mockStore.advanceFromSubmitted(applicationId);
  },

  async markDocumentOpened(applicationId, docId) {
    return await mockStore.markDocumentOpened(applicationId, docId);
  },

  async reviewDocument(applicationId, docId, status, note) {
    return await mockStore.reviewDocument(applicationId, docId, status, note);
  },

  async setIdentityVerified(applicationId, verified) {
    return await mockStore.setIdentityVerified(applicationId, verified);
  },

  async completeStage2(applicationId) {
    return await mockStore.completeStage2(applicationId);
  },

  async updateBiometrics(applicationId, patch) {
    return await mockStore.updateBiometrics(applicationId, patch);
  },

  async completeStage3(applicationId) {
    return await mockStore.completeStage3(applicationId);
  },

  async saveDraftDocument(applicationId, payload) {
    return await mockStore.saveDraftDocument(applicationId, payload);
  },

  async completeStage4(applicationId) {
    return await mockStore.completeStage4(applicationId);
  },

  async toggleStage5PaymentConfirmation(applicationId, confirmed, registrarName) {
    return await mockStore.toggleStage5PaymentConfirmation(applicationId, confirmed, registrarName);
  },

  async completeStage5(applicationId) {
    return await mockStore.completeStage5(applicationId);
  },

  async approveStage6(applicationId) {
    return await mockStore.approveStage6(applicationId);
  },

  async runStage7Sync(applicationId, opts) {
    return await mockStore.runStage7Sync(applicationId, opts);
  },

  async returnToStage(applicationId, targetStage, reason) {
    return await mockStore.returnToStage(applicationId, targetStage, reason);
  },
};

export default verificationService;
