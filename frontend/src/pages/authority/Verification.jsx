import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  Copy,
  FileText,
  Landmark,
  Link2,
  Loader2,
  RotateCcw,
  SearchX,
  ShieldCheck,
  User,
} from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import MutationStepper from '@/components/MutationStepper';
import TransactionStatusPill from '@/components/TransactionStatusPill';
import StageDocumentsPanel from '@/components/registrar/stages/StageDocumentsPanel';
import StageBiometricsPanel from '@/components/registrar/stages/StageBiometricsPanel';
import StageDraftPdfPanel from '@/components/registrar/stages/StageDraftPdfPanel';
import StagePaymentPanel from '@/components/registrar/stages/StagePaymentPanel';
import StageApprovalPanel from '@/components/registrar/stages/StageApprovalPanel';
import StageBlockchainPanel from '@/components/registrar/stages/StageBlockchainPanel';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { isMockMode } from '@/api/client';
import applicationService from '@/services/applicationService';
import authService from '@/services/authService';
import propertyService from '@/services/propertyService';
import registrarService from '@/services/registrarService';
import verificationService from '@/services/verificationService';
import { WORKFLOW_STAGES } from '@/utils/statuses';

const REJECTION_REASONS = [
  'Incomplete documents submitted',
  'Identity (KYC) verification failed',
  'Mismatched land records',
  'Encumbrance certificate missing',
  'Forged document suspected',
  'Other',
];

function formatSubmittedOn(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return String(ts);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatArea(areaSqFt) {
  if (!areaSqFt) return '—';
  const ha = (areaSqFt * 0.0000092903).toFixed(4);
  return `${ha} ha (${Number(areaSqFt).toLocaleString('en-IN')} sq. ft)`;
}

function CopyButton({ value, label }) {
  if (!value) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={`Copy ${label}`}
          onClick={async (e) => {
            e.stopPropagation();
            try {
              await navigator.clipboard.writeText(value);
              toast.success('Copied');
            } catch {
              toast.error('Could not copy');
            }
          }}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Copy {label}</TooltipContent>
    </Tooltip>
  );
}

function DetailRow({ label, children, mono }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('text-xs font-semibold text-foreground sm:text-right', mono && 'font-mono')}>
        {children}
      </dd>
    </div>
  );
}

export default function Verification() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [application, setApplication] = useState(null);
  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Dialogs
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectComments, setRejectComments] = useState('');

  const [resubmitOpen, setResubmitOpen] = useState(false);
  const [resubmitReason, setResubmitReason] = useState('');

  const [returnOpen, setReturnOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState('2');
  const [returnReason, setReturnReason] = useState('');

  const loadData = useCallback(async () => {
    try {
      const app = await applicationService.getApplicationById(id);
      setApplication(app);
      if (app?.property) {
        setProperty(app.property);
      } else if (app?.propertyId) {
        try {
          const prop = await propertyService.getPropertyById(app.propertyId);
          setProperty(prop);
        } catch {
          // Registrar role cannot call /citizen/properties; rely on app.property
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Poll while Stage 7 is actively processing
  useEffect(() => {
    if (!application) return;
    if (
      application.applicationStatus === 'PROCESSING' ||
      application.blockchainStatus === 'PENDING' ||
      application.blockchainStatus === 'CONFIRMED'
    ) {
      const timer = setInterval(loadData, 900);
      return () => clearInterval(timer);
    }
  }, [application, loadData]);

  const stage = application?.currentStage || 1;
  const stageMeta = WORKFLOW_STAGES.find((s) => s.number === stage) || WORKFLOW_STAGES[0];
  const isTerminal =
    application?.applicationStatus === 'COMPLETED' ||
    application?.applicationStatus === 'REJECTED' ||
    application?.applicationStatus === 'RESUBMISSION';

  // Per-stage checklist for CURRENT stage only
  const stageChecklist = useMemo(() => {
    if (!application) return [];
    const docs = application.documents || [];
    const b = application.biometrics || {};
    const draft = application.draftDocument;
    const isPaymentConfirmed = Boolean(application.paymentConfirmed);

    switch (stage) {
      case 1:
        return [{ label: 'Application submitted by citizen', ok: true }];
      case 2:
        return [
          {
            label: 'All uploaded documents opened & previewed',
            ok: docs.length > 0 && docs.every((d) => d.opened),
          },
          {
            label: 'All documents marked OK',
            ok: docs.length > 0 && docs.every((d) => d.reviewStatus === 'OK'),
          },
          {
            label: 'Identity verification confirmed',
            ok: Boolean(application.identityVerified),
          },
        ];
      case 3:
        return [
          { label: 'Seller & Buyer photos captured', ok: Boolean(b.sellerPhoto && b.buyerPhoto) },
          {
            label: 'All 4 signatures uploaded (Seller, Buyer, 2 Witnesses)',
            ok: Boolean(
              b.sellerSignature && b.buyerSignature && b.witness1Signature && b.witness2Signature
            ),
          },
        ];
      case 4:
        return [
          { label: 'Draft Registry PDF generated', ok: Boolean(draft) },
          { label: 'Document hash is up to date (not stale)', ok: Boolean(draft && !draft.stale) },
        ];
      case 5:
        return [{ label: 'Payment confirmed by registrar', ok: isPaymentConfirmed }];
      case 6:
        return [
          { label: 'Stages 2–5 verified & complete', ok: Boolean(draft && !draft.stale && isPaymentConfirmed) },
          { label: 'Ready for irreversible approval', ok: Boolean(draft && !draft.stale && isPaymentConfirmed) },
        ];
      case 7:
      default:
        return [
          { label: 'Application approved', ok: true },
          {
            label: 'Blockchain sync completed',
            ok: application.applicationStatus === 'COMPLETED',
          },
        ];
    }
  }, [application, stage]);

  const stageConditionsMet = stageChecklist.every((item) => item.ok);

  const primaryBlockReason = useMemo(() => {
    if (stageConditionsMet) return '';
    const firstMissing = stageChecklist.find((c) => !c.ok);
    return firstMissing ? `Required: ${firstMissing.label}` : 'Complete stage requirements first';
  }, [stageChecklist, stageConditionsMet]);

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    try {
      const updated = await fn();
      setApplication(updated);
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePrimaryAction = async () => {
    if (!application) return;
    if (stage === 1) {
      return runAction(
        () => verificationService.advanceFromSubmitted(application.id),
        'Moved to Stage 2: Identity & Document Verification'
      );
    }
    if (stage === 2) {
      if (!isMockMode()) {
        return runAction(async () => {
          await registrarService.verifyIdentity(application.id, {
            offlinePresenceVerified: true,
            ekycVerified: true,
            docsVerified: true,
          });
          return {
            ...application,
            applicationStatus: 'UNDER_VERIFICATION',
            appointmentStatus: 'OFFLINE_VERIFIED',
            currentStage: 3,
          };
        }, 'Stage 2 complete — moved to Biometrics & Signatures');
      }
      return runAction(
        () => verificationService.completeStage2(application.id),
        'Stage 2 complete — moved to Biometrics & Signatures'
      );
    }
    if (stage === 3) {
      if (!isMockMode()) {
        const b = application.biometrics || {};
        return runAction(async () => {
          await registrarService.initiateTransfer(application.id, {
            sellerSignatureHash: b.sellerSignature?.fileHash || undefined,
            buyerSignatureHash: b.buyerSignature?.fileHash || undefined,
            witnessSignatureHash:
              b.witness1Signature?.fileHash || b.witness2Signature?.fileHash || undefined,
            mapAndChaturSeemaVerified: true,
          });
          return {
            ...application,
            applicationStatus: 'UNDER_VERIFICATION',
            appointmentStatus: 'TRANSFER_INITIATED',
            currentStage: 4,
          };
        }, 'Stage 3 complete — moved to Registry Document (Draft)');
      }
      return runAction(
        () => verificationService.completeStage3(application.id),
        'Stage 3 complete — moved to Registry Document (Draft)'
      );
    }
    if (stage === 4) {
      return runAction(
        () => verificationService.completeStage4(application.id),
        'Stage 4 complete — moved to Payment Confirmation'
      );
    }
    if (stage === 5) {
      return runAction(
        () => verificationService.completeStage5(application.id),
        'Stage 5 complete — moved to Final Review & Approval'
      );
    }
    if (stage === 6) {
      return runAction(
        () => verificationService.approveStage6(application.id),
        'Application approved — ready for Blockchain Sync'
      );
    }
  };

  const primaryButtonLabel = {
    1: 'Begin Verification (Stage 2)',
    2: 'Complete Document Verification',
    3: 'Continue to Registry Draft',
    4: 'Continue to Payment Confirmation (Stage 5)',
    5: 'Proceed to Final Review',
    6: 'Approve Application',
  }[stage];

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-6 p-4 md:p-6">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </AppShell>
    );
  }

  if (!application) {
    return (
      <AppShell>
        <div className="p-6">
          <EmptyState
            icon={SearchX}
            title="Application not found"
            description={`No application found with ID ${id}.`}
            action={
              <Button onClick={() => navigate('/authority/applications')}>
                Back to Queue
              </Button>
            }
          />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <PageHeader
          eyebrow={`Stage ${stage} of 7 · ${stageMeta.label}`}
          title={
            <span className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono">{application.id}</span>
              <TransactionStatusPill
                status={application.applicationStatus}
                type="application"
                showIcon
              />
            </span>
          }
          description={
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                Parcel:{' '}
                <strong className="text-foreground">
                  {application.plotNumber || property?.plotNumber || '—'}
                </strong>
                {application.khasraNumber ? ` (${application.khasraNumber})` : ''}
              </span>
              <span aria-hidden>·</span>
              <span>
                {application.sellerName} → {application.buyerName}
              </span>
            </span>
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/authority/applications')}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Back to Queue
            </Button>
          }
        />

        {/* 7-Stage Stepper */}
        <MutationStepper
          applicationStatus={application.applicationStatus}
          blockchainStatus={application.blockchainStatus}
          currentStage={application.currentStage}
          stageStates={application.stageStates}
        />

        {/* Rejection / Resubmission Banners */}
        {application.applicationStatus === 'REJECTED' && (
          <Alert variant="destructive">
            <Ban className="h-4 w-4" />
            <AlertTitle>Application Rejected</AlertTitle>
            <AlertDescription className="text-xs">
              <strong>Reason:</strong> {application.rejectionReason || 'Not specified'}
              {application.rejectionComments ? ` — ${application.rejectionComments}` : ''}
            </AlertDescription>
          </Alert>
        )}

        {application.applicationStatus === 'RESUBMISSION' && (
          <Alert>
            <RotateCcw className="h-4 w-4" />
            <AlertTitle>Resubmission Requested</AlertTitle>
            <AlertDescription className="text-xs">
              <strong>Reason:</strong>{' '}
              {application.resubmissionReason || application.resubmissionRemarks || 'Not specified'}
            </AlertDescription>
          </Alert>
        )}

        {/* Main 2-column layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.65fr_1fr]">
          {/* Left: Current Stage Action Panel + Tabs */}
          <div className="flex flex-col gap-6">
            {/* Current Stage Workspace */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      Stage {stage}: {stageMeta.label}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Complete the current stage requirements to advance the application.
                    </CardDescription>
                  </div>
                  <Badge variant="info">Stage {stage} / 7</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {stage === 1 && (
                  <p className="text-xs text-muted-foreground">
                    Citizen submitted this transfer application on{' '}
                    <strong className="text-foreground">
                      {formatSubmittedOn(application.submittedAt)}
                    </strong>
                    . Start Stage 2 to inspect uploaded documents and verify party identities.
                  </p>
                )}

                {stage === 2 && (
                  <StageDocumentsPanel
                    documents={application.documents || []}
                    identityVerified={Boolean(application.identityVerified)}
                    disabled={busy || isTerminal}
                    onOpenDoc={(docId) => {
                      if (!isMockMode()) {
                        setApplication((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: (prev.documents || []).map((d) =>
                                  (d.docId || d.id) === docId ? { ...d, opened: true } : d
                                ),
                              }
                            : prev
                        );
                        return;
                      }
                      return runAction(() => verificationService.markDocumentOpened(application.id, docId));
                    }}
                    onReviewDoc={(docId, status) => {
                      if (!isMockMode()) {
                        setApplication((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: (prev.documents || []).map((d) =>
                                  (d.docId || d.id) === docId
                                    ? { ...d, opened: true, reviewStatus: status }
                                    : d
                                ),
                              }
                            : prev
                        );
                        toast.success(status === 'OK' ? 'Document verified (OK)' : 'Document marked with problem');
                        return;
                      }
                      return runAction(() =>
                        verificationService.reviewDocument(application.id, docId, status)
                      );
                    }}
                    onToggleIdentity={(val) => {
                      if (!isMockMode()) {
                        setApplication((prev) => (prev ? { ...prev, identityVerified: val } : prev));
                        return;
                      }
                      return runAction(() => verificationService.setIdentityVerified(application.id, val));
                    }}
                  />
                )}

                {stage === 3 && (
                  <StageBiometricsPanel
                    biometrics={application.biometrics || {}}
                    sellerName={application.sellerName}
                    buyerName={application.buyerName}
                    onUploadBiometric={async (slotKey, documentType, file) => {
                      const doc = await registrarService.uploadBiometric(
                        application.id,
                        file,
                        documentType
                      );
                      const previewUrl = URL.createObjectURL(file);
                      setApplication((prev) =>
                        prev
                          ? {
                              ...prev,
                              biometrics: {
                                ...(prev.biometrics || {}),
                                [slotKey]: {
                                  docId: doc.docId || doc.id,
                                  type: doc.type || documentType,
                                  fileName: doc.fileName || file.name,
                                  mimeType: doc.mimeType || file.type,
                                  fileHash: doc.fileHash,
                                  cid: doc.cid,
                                  gatewayUrl: doc.gatewayUrl,
                                  previewUrl,
                                },
                              },
                            }
                          : prev
                      );
                      toast.success(`${documentType.replace(/_/g, ' ')} uploaded to Pinata IPFS.`);
                    }}
                    onRemoveBiometric={async (slotKey, documentType) => {
                      await registrarService.removeBiometric(application.id, documentType);
                      setApplication((prev) => {
                        if (!prev) return prev;
                        const nextBio = { ...(prev.biometrics || {}) };
                        delete nextBio[slotKey];
                        return { ...prev, biometrics: nextBio };
                      });
                      toast.success(`${documentType.replace(/_/g, ' ')} removed.`);
                    }}
                  />
                )}

                {stage === 4 && (
                  <StageDraftPdfPanel
                    application={application}
                    property={property}
                    onSaveDraft={(payload) =>
                      runAction(
                        () => verificationService.saveDraftDocument(application.id, payload),
                        'Draft registry PDF generated and hashed'
                      )
                    }
                  />
                )}

                {stage === 5 && (
                  <StagePaymentPanel
                    application={application}
                    busy={busy}
                    onToggleConfirm={(confirmed) =>
                      runAction(
                        () =>
                          verificationService.toggleStage5PaymentConfirmation(
                            application.id,
                            confirmed,
                            authService.getCurrentUser()?.name || 'Sub-Registrar'
                          ),
                        confirmed
                          ? 'Payment confirmed by registrar'
                          : 'Payment confirmation unchecked'
                      )
                    }
                  />
                )}

                {stage === 6 && <StageApprovalPanel application={application} />}

                {stage === 7 && (
                  <StageBlockchainPanel
                    application={application}
                    syncing={busy}
                    onStartSync={(simulateFailure) =>
                      runAction(() =>
                        verificationService.runStage7Sync(application.id, { simulateFailure })
                      )
                    }
                    onSimulateFailure={() =>
                      runAction(
                        () =>
                          verificationService.runStage7Sync(application.id, {
                            simulateFailure: true,
                          }),
                        'Simulated sync failure triggered'
                      )
                    }
                  />
                )}

                {/* Stage Action Bar */}
                {!isTerminal && stage < 7 && (
                  <div className="flex flex-col gap-2 border-t pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {stage >= 3 && stage <= 6 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                              setReturnTarget(String(stage - 1));
                              setReturnOpen(true);
                            }}
                            className="gap-1.5 text-xs"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Return
                          </Button>
                        )}
                        {stage === 2 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setResubmitOpen(true)}
                            className="gap-1.5 text-xs"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Request Resubmission
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={busy}
                          onClick={() => setRejectOpen(true)}
                          className="gap-1.5 text-xs"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject
                        </Button>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        disabled={busy || !stageConditionsMet}
                        onClick={handlePrimaryAction}
                        className="gap-1.5 text-xs"
                      >
                        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {primaryButtonLabel}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                    {!stageConditionsMet && primaryBlockReason && (
                      <p className="text-right text-[11px] text-warning-foreground">
                        {primaryBlockReason}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Reference Tabs (Overview, Documents, Parties & KYC, Blockchain) */}
            <Tabs defaultValue="overview">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="overview" className="gap-1.5">
                  <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                  Overview
                </TabsTrigger>
                <TabsTrigger value="documents" className="gap-1.5">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Documents ({application.documents?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="parties" className="gap-1.5">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Parties &amp; KYC
                </TabsTrigger>
                <TabsTrigger value="blockchain" className="gap-1.5">
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Blockchain
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Property &amp; Application Summary</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <dl className="divide-y">
                      <DetailRow label="Property ID" mono>
                        <span className="inline-flex items-center gap-1">
                          {application.propertyId}
                          <CopyButton value={application.propertyId} label="Property ID" />
                        </span>
                      </DetailRow>
                      <DetailRow label="Plot / Khasra" mono>
                        {application.plotNumber || property?.plotNumber || '—'} ·{' '}
                        {application.khasraNumber || property?.khasraNumber || '—'}
                      </DetailRow>
                      <DetailRow label="Surface Area" mono>
                        {formatArea(property?.areaSqFt)}
                      </DetailRow>
                      <DetailRow label="Submitted On">
                        {formatSubmittedOn(application.submittedAt)}
                      </DetailRow>
                      <DetailRow label="Payment Confirmation">
                        {application.paymentConfirmed
                          ? `Confirmed by ${application.paymentConfirmedBy || 'Sub-Registrar'}${
                              application.paymentConfirmedAt
                                ? ` on ${new Date(application.paymentConfirmedAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}`
                                : ''
                            }`
                          : 'Pending registrar confirmation'}
                      </DetailRow>
                    </dl>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="documents">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Uploaded Citizen Documents</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <StageDocumentsPanel
                      documents={application.documents || []}
                      identityVerified={Boolean(application.identityVerified)}
                      disabled={stage !== 2 || busy || isTerminal}
                      onOpenDoc={(docId) =>
                        runAction(() => verificationService.markDocumentOpened(application.id, docId))
                      }
                      onReviewDoc={(docId, status) =>
                        runAction(() =>
                          verificationService.reviewDocument(application.id, docId, status)
                        )
                      }
                      onToggleIdentity={(val) =>
                        runAction(() => verificationService.setIdentityVerified(application.id, val))
                      }
                    />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="parties">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Transfer Parties</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border bg-background/40 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                          Seller (Current Owner)
                        </p>
                        <p className="mt-1 font-semibold text-foreground">
                          {application.sellerName || '—'}
                        </p>
                        <p className="text-muted-foreground">{application.sellerPhone || '—'}</p>
                      </div>
                      <div className="rounded-lg border bg-background/40 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                          Buyer (Transferee)
                        </p>
                        <p className="mt-1 font-semibold text-foreground">
                          {application.buyerName || '—'}
                        </p>
                        <p className="text-muted-foreground">{application.buyerPhone || '—'}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="blockchain">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Ledger &amp; Registry Record</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <dl className="divide-y">
                      <DetailRow label="Blockchain Status">
                        {application.blockchainStatus || 'Not anchored yet'}
                      </DetailRow>
                      <DetailRow label="Registry Number" mono>
                        {application.registryNumber || '—'}
                      </DetailRow>
                      <DetailRow label="Transaction Hash" mono>
                        <span className="inline-flex items-center gap-1 break-all">
                          {application.txHash || '—'}
                          <CopyButton value={application.txHash} label="TX Hash" />
                        </span>
                      </DetailRow>
                    </dl>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>

          {/* Right Column: Per-stage Checklist for CURRENT stage only */}
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  Stage {stage} Checklist
                </CardTitle>
                <CardDescription className="text-xs">
                  Requirements for {stageMeta.label}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {stageChecklist.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-2.5 rounded-lg border bg-background/40 p-2.5 text-xs"
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                        item.ok
                          ? 'border-success bg-success text-primary-foreground'
                          : 'border-muted-foreground/40 text-transparent'
                      )}
                      aria-hidden="true"
                    >
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    <span className={item.ok ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Reject Dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Application</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {application.id}. This is recorded on the application.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="reject-reason">Rejection Reason</Label>
              <Select value={rejectReason} onValueChange={setRejectReason}>
                <SelectTrigger id="reject-reason">
                  <SelectValue placeholder="Select a reason..." />
                </SelectTrigger>
                <SelectContent>
                  {REJECTION_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reject-comments">Additional Comments</Label>
              <Textarea
                id="reject-comments"
                value={rejectComments}
                onChange={(e) => setRejectComments(e.target.value)}
                placeholder="Explain the discrepancy..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason || busy}
              onClick={async () => {
                await runAction(
                  () =>
                    verificationService.rejectApplication(
                      application.id,
                      rejectReason,
                      rejectComments
                    ),
                  'Application rejected'
                );
                setRejectOpen(false);
              }}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request Resubmission Dialog */}
      <Dialog open={resubmitOpen} onOpenChange={setResubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Resubmission</DialogTitle>
            <DialogDescription>
              Specify what the citizen must correct and re-upload.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="resubmit-reason">Reason (required)</Label>
            <Textarea
              id="resubmit-reason"
              value={resubmitReason}
              onChange={(e) => setResubmitReason(e.target.value)}
              placeholder="e.g., Sale deed scan is blurred; please upload a clear PDF."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResubmitOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!resubmitReason.trim() || busy}
              onClick={async () => {
                await runAction(
                  () =>
                    verificationService.requestResubmission(application.id, resubmitReason.trim()),
                  'Resubmission requested'
                );
                setResubmitOpen(false);
              }}
            >
              Send Resubmission Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Return to Earlier Stage Dialog */}
      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return to Earlier Stage</DialogTitle>
            <DialogDescription>
              Returning marks later stages as RETURNED / NOT_STARTED until re-verified.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="return-stage">Target Stage</Label>
              <Select value={returnTarget} onValueChange={setReturnTarget}>
                <SelectTrigger id="return-stage">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORKFLOW_STAGES.filter((s) => s.number >= 1 && s.number < stage).map((s) => (
                    <SelectItem key={s.number} value={String(s.number)}>
                      Stage {s.number}: {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="return-reason">Note (optional)</Label>
              <Textarea
                id="return-reason"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Reason for returning..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                await runAction(
                  () =>
                    verificationService.returnToStage(
                      application.id,
                      Number(returnTarget),
                      returnReason.trim()
                    ),
                  `Returned to Stage ${returnTarget}`
                );
                setReturnOpen(false);
              }}
            >
              Return Stage
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
