import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Check, Download, Eye, FileText, Loader2, ShieldCheck, X } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { isMockMode } from '@/api/client';
import registrarService from '@/services/registrarService';
import { DOCUMENT_TYPE_LABELS } from '@/utils/statuses';

export default function StageDocumentsPanel({
  documents = [],
  identityVerified = false,
  disabled = false,
  onOpenDoc,
  onReviewDoc,
  onToggleIdentity,
}) {
  const [previewDocId, setPreviewDocId] = useState(null);
  const [previewState, setPreviewState] = useState({
    loading: false,
    objectUrl: null,
    mimeType: '',
    storedHash: null,
    error: null,
    integrityFailed: false,
    mismatchDetails: null,
  });
  const activeBlobUrlRef = useRef(null);

  const activePreview = documents.find((d) => (d.docId || d.id) === previewDocId) || null;

  const revokeActiveBlob = () => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeActiveBlob();
    };
  }, []);

  const handleCloseModal = () => {
    revokeActiveBlob();
    setPreviewDocId(null);
    setPreviewState({
      loading: false,
      objectUrl: null,
      mimeType: '',
      storedHash: null,
      error: null,
      integrityFailed: false,
      mismatchDetails: null,
    });
  };

  const handleOpen = async (doc) => {
    const id = doc.docId || doc.id;
    revokeActiveBlob();
    setPreviewDocId(id);

    if (!doc.opened) {
      onOpenDoc?.(id);
    }

    if (isMockMode() || doc.previewUrl?.startsWith('blob:')) {
      setPreviewState({
        loading: false,
        objectUrl: doc.previewUrl || null,
        mimeType: doc.mimeType || (doc.fileName?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
        storedHash: doc.hash || doc.fileHash || null,
        error: doc.integrity === 'MISMATCH' ? 'Document integrity verification failed.' : null,
        integrityFailed: doc.integrity === 'MISMATCH',
        mismatchDetails: null,
      });
      return;
    }

    setPreviewState({
      loading: true,
      objectUrl: null,
      mimeType: '',
      storedHash: doc.hash || doc.fileHash || null,
      error: null,
      integrityFailed: false,
      mismatchDetails: null,
    });

    try {
      const result = await registrarService.previewDocument(id);
      activeBlobUrlRef.current = result.objectUrl;
      setPreviewState({
        loading: false,
        objectUrl: result.objectUrl,
        mimeType: result.mimeType,
        storedHash: result.storedHash || doc.hash || doc.fileHash || null,
        error: null,
        integrityFailed: false,
        mismatchDetails: null,
      });
    } catch (err) {
      const isIntegrityFailure =
        err.code === 'INTEGRITY_VERIFICATION_FAILED' || err.status === 422;
      setPreviewState({
        loading: false,
        objectUrl: null,
        mimeType: '',
        storedHash: err.data?.storedHash || doc.hash || doc.fileHash || null,
        error: err.message || 'Failed to retrieve and verify document.',
        integrityFailed: isIntegrityFailure,
        mismatchDetails: err.data || null,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5">
        {documents.map((doc) => {
          const label = DOCUMENT_TYPE_LABELS[doc.type] || doc.type;
          const isOk = doc.reviewStatus === 'OK';
          const isProblem = doc.reviewStatus === 'PROBLEM';
          return (
            <div
              key={doc.docId}
              className="flex flex-col gap-2.5 rounded-lg border bg-background/50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="font-semibold text-foreground">{label}</span>
                  {doc.integrity === 'MISMATCH' && (
                    <Badge variant="error" className="text-[10px]">
                      <AlertTriangle className="mr-1 h-3 w-3" /> Hash Mismatch
                    </Badge>
                  )}
                  {doc.opened ? (
                    <Badge variant="neutral" className="text-[10px]">Opened</Badge>
                  ) : (
                    <Badge variant="warning" className="text-[10px]">Must open first</Badge>
                  )}
                </div>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {doc.fileName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 px-2.5 text-xs"
                  onClick={() => handleOpen(doc)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isOk ? 'default' : 'outline'}
                  disabled={disabled || !doc.opened}
                  title={!doc.opened ? 'Open and preview the document first' : undefined}
                  onClick={() => onReviewDoc?.(doc.docId, 'OK')}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  OK
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isProblem ? 'destructive' : 'outline'}
                  disabled={disabled}
                  onClick={() => onReviewDoc?.(doc.docId, 'PROBLEM')}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Problem
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Document Preview Modal */}
      <Dialog open={Boolean(activePreview)} onOpenChange={(open) => { if (!open) handleCloseModal(); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
              <span>Preview: {activePreview?.fileName}</span>
              {!previewState.loading && !previewState.error && previewState.objectUrl && (
                <Badge variant="success" className="gap-1 text-[11px]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Integrity Verified
                </Badge>
              )}
              {previewState.integrityFailed && (
                <Badge variant="error" className="gap-1 text-[11px]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Integrity Failed
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px] break-all">
              Stored Hash: {previewState.storedHash || activePreview?.hash || activePreview?.fileHash || '—'}
            </DialogDescription>
          </DialogHeader>

          {previewState.loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
              <span>Fetching from Pinata IPFS & verifying SHA-256 hash...</span>
            </div>
          ) : previewState.error ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>
                {previewState.integrityFailed
                  ? 'Document Integrity Verification Failure'
                  : 'Document Preview Unavailable'}
              </AlertTitle>
              <AlertDescription className="space-y-2 text-xs">
                <p>{previewState.error}</p>
                {previewState.mismatchDetails?.computedHash && (
                  <div className="rounded bg-background/60 p-2 font-mono text-[11px] break-all">
                    <div>Stored: {previewState.mismatchDetails.storedHash}</div>
                    <div>Computed: {previewState.mismatchDetails.computedHash}</div>
                  </div>
                )}
              </AlertDescription>
            </Alert>
          ) : previewState.objectUrl ? (
            <div className="space-y-3">
              {(previewState.mimeType?.toLowerCase().includes('pdf') ||
                activePreview?.fileName?.toLowerCase().endsWith('.pdf')) ? (
                <iframe
                  title={activePreview?.fileName || 'Document Preview'}
                  src={`${previewState.objectUrl}#toolbar=0&navpanes=0`}
                  className="h-[62vh] w-full rounded border bg-white"
                />
              ) : (
                <img
                  src={previewState.objectUrl}
                  alt={activePreview?.fileName || 'Document Preview'}
                  className="max-h-[62vh] w-full rounded border bg-slate-900 object-contain"
                />
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <a
                  href={previewState.objectUrl}
                  download={activePreview?.fileName || 'document'}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </a>
                {!disabled && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const docId = activePreview?.docId || activePreview?.id;
                      if (docId) onReviewDoc?.(docId, 'OK');
                      handleCloseModal();
                    }}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark Verified (OK)
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No preview content available.
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Identity-verified checkbox */}
      <div className="flex items-center gap-2.5 rounded-lg border bg-background/40 p-3">
        <Checkbox
          id="identity-verified-checkbox"
          checked={identityVerified}
          disabled={disabled}
          onCheckedChange={(checked) => onToggleIdentity?.(Boolean(checked))}
        />
        <Label htmlFor="identity-verified-checkbox" className="cursor-pointer text-xs font-medium">
          Seller and buyer identities verified against uploaded IDs (demo)
        </Label>
      </div>
    </div>
  );
}
