// Application Service

import apiClient, { isMockMode } from '../api/client';
import mockStore from '../api/mock/store';

function mapAppointmentStatusToAppStatus(status) {
  switch (status) {
    case 'COMPLETED':
      return 'COMPLETED';
    case 'ANCHORING':
      return 'PROCESSING';
    case 'ANCHOR_FAILED':
      return 'FAILED';
    case 'REJECTED':
    case 'CANCELLED':
      return 'REJECTED';
    case 'OFFLINE_VERIFIED':
    case 'DOCS_VERIFIED':
    case 'TRANSFER_INITIATED':
    case 'KHASRA_GENERATED':
    case 'PAYMENT_PENDING':
    case 'PAID':
      return 'UNDER_VERIFICATION';
    case 'PENDING':
    case 'SCHEDULED':
    default:
      return 'SUBMITTED';
  }
}

function mapAppointmentStatusToStage(status) {
  switch (status) {
    case 'OFFLINE_VERIFIED':
    case 'DOCS_VERIFIED':
      return 3;
    case 'TRANSFER_INITIATED':
      return 4;
    case 'KHASRA_GENERATED':
    case 'PAYMENT_PENDING':
      return 5;
    case 'PAID':
      return 6;
    case 'ANCHORING':
    case 'ANCHOR_FAILED':
    case 'COMPLETED':
      return 7;
    case 'PENDING':
    case 'SCHEDULED':
    default:
      return 2;
  }
}

const BIOMETRIC_TYPE_TO_KEY = {
  SELLER_PHOTO: 'sellerPhoto',
  BUYER_PHOTO: 'buyerPhoto',
  SELLER_SIGNATURE: 'sellerSignature',
  BUYER_SIGNATURE: 'buyerSignature',
  WITNESS1_SIGNATURE: 'witness1Signature',
  WITNESS2_SIGNATURE: 'witness2Signature',
};

function extractBiometricsFromDocuments(docs = []) {
  const biometrics = {};
  for (const d of docs) {
    const key = BIOMETRIC_TYPE_TO_KEY[d?.type];
    if (key) {
      biometrics[key] = {
        docId: d.docId || d.id,
        type: d.type,
        fileName: d.fileName,
        mimeType: d.mimeType,
        fileHash: d.fileHash || d.hash || null,
        cid: d.cid || null,
        gatewayUrl: d.gatewayUrl || null,
      };
    }
  }
  return biometrics;
}

function normalizeAppointmentAsApplication(apt) {
  if (!apt) return null;
  const dateStr = apt.date ? String(apt.date).slice(0, 10) : '';
  return {
    id: apt.id,
    propertyId: apt.propertyId,
    plotNumber: apt.property?.plotNumber || null,
    khasraNumber: apt.property?.khasraNumber || null,
    property: apt.property || null,
    applicationStatus: mapAppointmentStatusToAppStatus(apt.status),
    appointmentStatus: apt.status,
    currentStage: mapAppointmentStatusToStage(apt.status),
    blockchainStatus:
      apt.status === 'COMPLETED'
        ? 'SYNCED'
        : apt.status === 'ANCHORING'
        ? 'PENDING'
        : apt.status === 'ANCHOR_FAILED'
        ? 'FAILED'
        : null,
    sellerName: apt.sellerName || apt.user?.name || 'Seller',
    buyerName: apt.buyerName || 'Buyer',
    seller: {
      id: apt.userId,
      name: apt.sellerName || apt.user?.name || 'Seller',
      phone: apt.sellerPhone || apt.user?.phone || '',
    },
    buyer: {
      id: apt.buyerId || null,
      name: apt.buyerName || 'Buyer',
      phone: apt.buyerPhone || '',
    },
    appointment: {
      id: apt.id,
      date: dateStr,
      slot: apt.slot,
      office: apt.office,
      status: apt.status,
    },
    documents: (apt.documents || [])
      .filter((d) => !BIOMETRIC_TYPE_TO_KEY[d?.type])
      .map((d) => ({
        ...d,
        docId: d.docId || d.id,
        hash: d.hash || d.fileHash,
      })),
    biometrics: extractBiometricsFromDocuments(apt.documents || []),
    verificationLog: apt.verificationLog || null,
    submittedAt: apt.createdAt,
  };
}

export const applicationService = {
  async lookupBuyer(query, currentUserId) {
    if (isMockMode()) {
      return await mockStore.lookupBuyer(query, currentUserId);
    }
    const res = await apiClient.get(`/citizen/buyers/lookup?q=${encodeURIComponent(query || '')}`);
    const buyers = res?.data?.buyers || [];
    return buyers[0] || null;
  },

  async getUserApplications(userId) {
    if (isMockMode()) {
      return await mockStore.getUserApplications(userId);
    }
    return [];
  },

  async getAllApplications(statusFilter) {
    if (isMockMode()) {
      return await mockStore.getAllApplications(statusFilter);
    }
    const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    const res = await apiClient.get(`/registrar/appointments${query}`);
    const appointments = res?.data?.appointments || [];
    return appointments.map(normalizeAppointmentAsApplication);
  },

  async getApplicationById(id) {
    if (isMockMode()) {
      return await mockStore.getApplicationById(id);
    }
    const res = await apiClient.get('/registrar/appointments');
    const appointments = res?.data?.appointments || [];
    const match = appointments.find((a) => a.id === id);
    if (!match) return null;
    const normalized = normalizeAppointmentAsApplication(match);
    try {
      const docsRes = await apiClient.get(`/registrar/appointments/${encodeURIComponent(id)}/documents`);
      if (Array.isArray(docsRes?.data?.documents)) {
        normalized.documents = docsRes.data.documents
          .filter((d) => !BIOMETRIC_TYPE_TO_KEY[d?.type])
          .map((d) => ({
            ...d,
            docId: d.docId || d.id,
            hash: d.hash || d.fileHash,
          }));
        normalized.biometrics = extractBiometricsFromDocuments(docsRes.data.documents);
      }
    } catch {
      // Fallback to raw documents included on appointment
    }
    return normalized;
  },

  async createApplication(data) {
    if (isMockMode()) {
      return await mockStore.createApplication(data);
    }
    // TODO(api-contract): path not yet defined in docs
    return await apiClient.post('/applications', data);
  },

  async addDocument(applicationId, docData) {
    if (isMockMode()) {
      return await mockStore.addDocument(applicationId, docData);
    }
    // TODO(api-contract): path not yet defined in docs
    return await apiClient.post(`/applications/${encodeURIComponent(applicationId)}/documents`, docData);
  },

  async submitApplication(applicationId) {
    if (isMockMode()) {
      return await mockStore.submitApplication(applicationId);
    }
    // TODO(api-contract): path not yet defined in docs
    return await apiClient.post(`/applications/${encodeURIComponent(applicationId)}/submit`);
  },
};

export default applicationService;
