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
    case 'KHASRA_GENERATED':
    case 'PAYMENT_PENDING':
      return 4;
    case 'PAID':
      return 5;
    case 'ANCHORING':
    case 'ANCHOR_FAILED':
      return 6;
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

function extractPaymentReceiptFromDocuments(docs = []) {
  const receipt = docs.find((d) => d?.type === 'TAX_RECEIPT');
  if (!receipt) return null;
  return {
    docId: receipt.docId || receipt.id,
    type: receipt.type,
    fileName: receipt.fileName,
    mimeType: receipt.mimeType,
    fileHash: receipt.fileHash || receipt.hash || null,
    cid: receipt.cid || null,
    gatewayUrl: receipt.gatewayUrl || null,
  };
}

function getPersistedDraftDocument(appointmentId, stage, fallbackHash) {
  try {
    const raw = localStorage.getItem(`bhumi_draft_${appointmentId}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore storage errors
  }
  if (stage >= 5) {
    return {
      sha256: fallbackHash || '0x_draft_verified',
      stale: false,
      status: 'DRAFT',
    };
  }
  return null;
}

function normalizeAppointmentAsApplication(apt) {
  if (!apt) return null;
  const dateStr = apt.date ? String(apt.date).slice(0, 10) : '';
  const stage = mapAppointmentStatusToStage(apt.status);
  const stage2Done = Boolean(apt.verificationLog?.docsVerified) || stage >= 3;
  const identityDone = Boolean(apt.verificationLog?.ekycVerified) || stage >= 3;
  const createdYear = apt.createdAt
    ? new Date(apt.createdAt).getFullYear()
    : new Date().getFullYear();
  const referenceCode =
    apt.referenceNo != null
      ? `APP-${createdYear}-${String(apt.referenceNo).padStart(3, '0')}`
      : `APT-${String(apt.id).slice(0, 8).toUpperCase()}`;
  return {
    id: apt.id,
    referenceNo: apt.referenceNo ?? null,
    referenceCode,
    isPartialTransfer: Boolean(apt.isPartialTransfer),
    transferArea: apt.transferArea ?? null,
    propertyId: apt.propertyId,
    plotNumber: apt.property?.plotNumber || null,
    khasraNumber: apt.property?.khasraNumber || null,
    property: apt.property || null,
    applicationStatus: mapAppointmentStatusToAppStatus(apt.status),
    appointmentStatus: apt.status,
    currentStage: stage,
    identityVerified: identityDone,
    draftDocument: getPersistedDraftDocument(apt.id, stage, apt.verificationLog?.sellerSignatureHash),
    blockchainStatus:
      apt.status === 'COMPLETED'
        ? 'SYNCED'
        : apt.status === 'ANCHORING'
        ? 'PENDING'
        : apt.status === 'ANCHOR_FAILED'
        ? 'FAILED'
        : null,
    txHash: apt.blockchainRecord?.txHash || null,
    registryNumber: apt.blockchainRecord?.propertyId || apt.propertyId || null,
    blockchainRecord: apt.blockchainRecord || null,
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
      .filter((d) => !BIOMETRIC_TYPE_TO_KEY[d?.type] && d?.type !== 'TAX_RECEIPT')
      .map((d) => ({
        ...d,
        docId: d.docId || d.id,
        hash: d.hash || d.fileHash,
        opened: d.opened ?? stage2Done,
        reviewStatus: d.reviewStatus || (stage2Done ? 'OK' : undefined),
      })),
    biometrics: extractBiometricsFromDocuments(apt.documents || []),
    paymentReceipt: extractPaymentReceiptFromDocuments(apt.documents || []),
    paymentHash: apt.payment?.paymentHash || null,
    paymentConfirmed:
      ['PAID', 'ANCHORING', 'COMPLETED'].includes(apt.status) || Boolean(apt.paymentConfirmedAt),
    paymentConfirmedAt: apt.paymentConfirmedAt || apt.payment?.paidAt || null,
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
    const res = await apiClient.get(`/registrar/appointments${query}`, {
      cache: 'no-store',
    });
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
        const stage2Done =
          Boolean(match.verificationLog?.docsVerified) || normalized.currentStage >= 3;
        normalized.documents = docsRes.data.documents
          .filter((d) => !BIOMETRIC_TYPE_TO_KEY[d?.type] && d?.type !== 'TAX_RECEIPT')
          .map((d) => ({
            ...d,
            docId: d.docId || d.id,
            hash: d.hash || d.fileHash,
            opened: d.opened ?? stage2Done,
            reviewStatus: d.reviewStatus || (stage2Done ? 'OK' : undefined),
          }));
        normalized.biometrics = extractBiometricsFromDocuments(docsRes.data.documents);
        const receipt = extractPaymentReceiptFromDocuments(docsRes.data.documents);
        if (receipt) normalized.paymentReceipt = receipt;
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
