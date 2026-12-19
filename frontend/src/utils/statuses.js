// Status definitions and metadata
// Provisional statuses per Assumption A8 (WORKFLOWS.md not yet finalized in docs)

export const APPLICATION_STATUSES = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  UNDER_VERIFICATION: 'UNDER_VERIFICATION',
  APPROVED: 'APPROVED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED',
  RESUBMISSION: 'RESUBMISSION',
  FAILED: 'FAILED',
};

export const BLOCKCHAIN_STATUSES = {
  SUBMITTED: 'SUBMITTED',
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  SYNCED: 'SYNCED',
  SYNC_FAILED: 'SYNC_FAILED',
  FAILED: 'FAILED',
};

export const KYC_STATUSES = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  FAILED: 'FAILED',
};

export const PAYMENT_STATUSES = {
  INITIATED: 'INITIATED',
  SUCCESSFUL: 'SUCCESSFUL',
  FAILED: 'FAILED',
};

export const DOCUMENT_TYPES = {
  SALE_DEED: 'SALE_DEED',
  IDENTITY_PROOF: 'IDENTITY_PROOF',
  LAND_MAP: 'LAND_MAP',
  ENCUMBRANCE_CERT: 'ENCUMBRANCE_CERT',
  TAX_RECEIPT: 'TAX_RECEIPT',
  E_REGISTRY: 'E_REGISTRY',
  AADHAAR: 'AADHAAR',
  PAN_CARD: 'PAN_CARD',
  KHASRA_DOC: 'KHASRA_DOC',
  PROPERTY_IMAGE: 'PROPERTY_IMAGE',
  BUYER_IMAGE_PROOF: 'BUYER_IMAGE_PROOF',
  CHATUR_SEEMA: 'CHATUR_SEEMA',
  WITNESS_DOCS: 'WITNESS_DOCS',
};

export const DOCUMENT_TYPE_LABELS = {
  SALE_DEED: 'Sale Deed Agreement',
  IDENTITY_PROOF: 'Identity Proof (Aadhaar / Passport)',
  LAND_MAP: 'Land Map & Boundaries',
  ENCUMBRANCE_CERT: 'Non-Encumbrance Certificate',
  TAX_RECEIPT: 'Tax Clearance Receipt',
  E_REGISTRY: 'Digital E-Registry Certificate',
  AADHAAR: 'Aadhaar Card',
  PAN_CARD: 'PAN Card',
  KHASRA_DOC: 'Khasra Document (Land Record Extract)',
  PROPERTY_IMAGE: 'Property Image',
  BUYER_IMAGE_PROOF: 'Buyer Image Proof',
  CHATUR_SEEMA: 'Chatur Seema (Boundary Description)',
  WITNESS_DOCS: 'Witness Documents',
};

export const USER_ROLES = {
  CITIZEN: 'CITIZEN',
  REGISTRAR: 'REGISTRAR',
  GOVERNMENT_HQ: 'GOVERNMENT_HQ',
};

// Styling variant mapping to the design tokens (see src/index.css)
export const STATUS_PILL_STYLES = {
  success: 'bg-success/15 text-success-foreground border border-success/30',
  warning: 'bg-warning/15 text-warning-foreground border border-warning/30',
  error: 'bg-destructive/15 text-destructive border border-destructive/30',
  info: 'bg-info/15 text-info-foreground border border-info/30',
  neutral: 'bg-muted/50 text-muted-foreground border border-border',
};

export function getApplicationStatusMeta(status) {
  switch (status) {
    case APPLICATION_STATUSES.DRAFT:
      return { label: 'Documents pending', variant: 'warning' };
    case APPLICATION_STATUSES.SUBMITTED:
      return { label: 'Submitted', variant: 'info' };
    case APPLICATION_STATUSES.UNDER_VERIFICATION:
      return { label: 'Under Verification', variant: 'warning' };
    case APPLICATION_STATUSES.APPROVED:
      return { label: 'Approved', variant: 'info' };
    case APPLICATION_STATUSES.PROCESSING:
      return { label: 'Processing', variant: 'info' };
    case APPLICATION_STATUSES.COMPLETED:
      return { label: 'Completed', variant: 'success' };
    case APPLICATION_STATUSES.REJECTED:
      return { label: 'Rejected', variant: 'error' };
    case APPLICATION_STATUSES.RESUBMISSION:
      return { label: 'Resubmission Requested', variant: 'warning' };
    case APPLICATION_STATUSES.FAILED:
      return { label: 'Failed', variant: 'error' };
    default:
      return { label: status || 'Unknown', variant: 'neutral' };
  }
}

export function getTransactionStatusMeta(status) {
  switch (status) {
    case BLOCKCHAIN_STATUSES.SUBMITTED:
      return { label: 'Tx Submitted', variant: 'info' };
    case BLOCKCHAIN_STATUSES.PENDING:
      return { label: 'Waiting for Confirmation', variant: 'warning' };
    case BLOCKCHAIN_STATUSES.CONFIRMED:
      return { label: 'Confirmed', variant: 'info' };
    case BLOCKCHAIN_STATUSES.SYNCED:
      return { label: 'Synchronized', variant: 'success' };
    case BLOCKCHAIN_STATUSES.SYNC_FAILED:
      return { label: 'Sync Failed', variant: 'error' };
    case BLOCKCHAIN_STATUSES.FAILED:
      return { label: 'Transaction Failed', variant: 'error' };
    default:
      return { label: status || 'Not Started', variant: 'neutral' };
  }
}

export function getKycStatusMeta(status) {
  switch (status) {
    case KYC_STATUSES.VERIFIED:
      return { label: 'KYC Verified', variant: 'success' };
    case KYC_STATUSES.FAILED:
      return { label: 'KYC Failed', variant: 'error' };
    case KYC_STATUSES.PENDING:
    default:
      return { label: 'KYC Pending', variant: 'warning' };
  }
}

export function getAppointmentStatusMeta(status) {
  switch (status) {
    case 'PENDING':
      return { label: 'Pending Review', variant: 'warning' };
    case 'SCHEDULED':
      return { label: 'Scheduled', variant: 'info' };
    case 'OFFLINE_VERIFIED':
      return { label: 'Approved · Identity Verified', variant: 'info' };
    case 'DOCS_VERIFIED':
      return { label: 'Approved · Docs Verified', variant: 'info' };
    case 'TRANSFER_INITIATED':
      return { label: 'Transfer Initiated', variant: 'info' };
    case 'KHASRA_GENERATED':
      return { label: 'Khasra Generated', variant: 'info' };
    case 'PAYMENT_PENDING':
      return { label: 'Approved · Payment Pending', variant: 'warning' };
    case 'PAID':
      return { label: 'Paid · Ready for Registry', variant: 'info' };
    case 'ANCHORING':
      return { label: 'Anchoring on Blockchain', variant: 'warning' };
    case 'ANCHOR_FAILED':
      return { label: 'Anchor Failed', variant: 'error' };
    case 'APPROVED':
      return { label: 'Approved', variant: 'success' };
    case 'COMPLETED':
      return { label: 'Approved & Completed', variant: 'success' };
    case 'REJECTED':
      return { label: 'Rejected', variant: 'error' };
    case 'CANCELLED':
      return { label: 'Cancelled', variant: 'neutral' };
    default:
      return { label: status || 'Pending', variant: 'neutral' };
  }
}

export function getPaymentStatusMeta(status) {
  switch (status) {
    case PAYMENT_STATUSES.SUCCESSFUL:
      return { label: 'Payment Successful', variant: 'success' };
    case PAYMENT_STATUSES.FAILED:
      return { label: 'Payment Failed', variant: 'error' };
    case PAYMENT_STATUSES.INITIATED:
    default:
      return { label: 'Payment Initiated', variant: 'warning' };
  }
}

export const STAGE_STATES = {
  NOT_STARTED: 'NOT_STARTED',
  IN_PROGRESS: 'IN_PROGRESS',
  DONE: 'DONE',
  RETURNED: 'RETURNED',
};

export const WORKFLOW_STAGES = [
  { number: 1, key: 'submitted', label: 'Submitted' },
  { number: 2, key: 'identity_docs', label: 'Identity & Document Verification' },
  { number: 3, key: 'biometrics_signatures', label: 'Biometrics & Signatures' },
  { number: 4, key: 'payment_confirmation', label: 'Payment Confirmation' },
  { number: 5, key: 'final_approval', label: 'Final Review & Approval' },
  { number: 6, key: 'blockchain_completion', label: 'Blockchain Sync & Completion' },
  { number: 7, key: 'registry_document', label: 'Registry Document (Final)' },
];

export function mapStageToOverallStatus(stageNumber, { approved = false, syncing = false, completed = false } = {}) {
  if (completed) return APPLICATION_STATUSES.COMPLETED;
  if (syncing) return APPLICATION_STATUSES.PROCESSING;
  if (approved || stageNumber === 7) return APPLICATION_STATUSES.APPROVED;
  if (stageNumber >= 2 && stageNumber <= 6) return APPLICATION_STATUSES.UNDER_VERIFICATION;
  return APPLICATION_STATUSES.SUBMITTED;
}
