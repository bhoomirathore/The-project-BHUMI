import React, { useRef, useState } from 'react';
import { CheckCircle2, Eye, FileText, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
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
import registrarService from '@/services/registrarService';

const ALLOWED_RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_RECEIPT_SIZE = 10 * 1024 * 1024;

function formatConfirmedDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function StagePaymentPanel({
  application,
  busy = false,
  onToggleConfirm,
  onUploadReceipt,
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const fileRef = useRef(null);

  const confirmed = Boolean(application?.paymentConfirmed);
  const isStageDone = application?.stageStates?.[5] === 'DONE';
  const receipt = application?.paymentReceipt || null;
  const paymentHash = application?.paymentHash || null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    if (!ALLOWED_RECEIPT_TYPES.includes(mime)) {
      const msg = 'Only PDF, JPG, or PNG files are accepted for payment receipts.';
      setUploadError(msg);
      toast.error(msg);
      return;
    }
    if (file.size > MAX_RECEIPT_SIZE) {
      const msg = 'Payment receipt must be 10 MB or smaller.';
      setUploadError(msg);
      toast.error(msg);
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      await onUploadReceipt?.(file);
    } catch (err) {
      const msg = err?.message || 'Failed to upload payment receipt.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenPreview = async () => {
    if (!receipt?.docId) return;
    setPreviewOpen(true);
    setPreviewLoading(true);
    try {
      const res = await registrarService.previewDocument(receipt.docId);
      setPreviewData(res);
    } catch (err) {
      toast.error(err?.message || 'Failed to load payment receipt preview.');
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleClosePreview = () => {
    if (previewData?.objectUrl) {
      URL.revokeObjectURL(previewData.objectUrl);
    }
    setPreviewData(null);
    setPreviewOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Payment Receipt Upload (Pinata IPFS + CID+Hash) */}
      <div className="rounded-lg border bg-background/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Payment Receipt Upload
            </p>
          </div>
          {receipt ? (
            <Badge variant="success" className="text-[10px] gap-1">
              <CheckCircle2 className="h-3 w-3" /> Pinata Stored
            </Badge>
          ) : (
            <Badge variant="neutral" className="text-[10px]">Required</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={receipt ? 'outline' : 'default'}
            disabled={busy || uploading || isStageDone}
            onClick={() => fileRef.current?.click()}
            className="gap-1.5 text-xs"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {uploading ? 'Uploading to Pinata...' : receipt ? 'Replace Receipt' : 'Upload Payment Receipt'}
          </Button>

          {receipt?.docId && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenPreview}
              className="gap-1.5 text-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview Receipt
            </Button>
          )}
        </div>

        {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}

        {receipt && (
          <div className="rounded-md border bg-card/60 p-3 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="truncate">{receipt.fileName}</span>
            </div>
            {receipt.cid && (
              <p className="font-mono text-[11px] text-muted-foreground break-all">
                CID: {receipt.cid}
              </p>
            )}
            {receipt.fileHash && (
              <p className="font-mono text-[11px] text-muted-foreground break-all">
                File Hash: {receipt.fileHash}
              </p>
            )}
            {paymentHash && (
              <p className="font-mono text-[11px] text-success-foreground break-all">
                CID + Hash: {paymentHash}
              </p>
            )}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/jpeg,image/jpg,image/png"
          className="hidden"
          onChange={handleFileChange}
          aria-label="Upload payment receipt"
        />
      </div>

      {/* Registrar Confirmation Checkbox */}
      <div className="rounded-lg border bg-background/50 p-4 space-y-3">
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <Checkbox
            checked={confirmed}
            disabled={busy || isStageDone}
            onCheckedChange={(val) => onToggleConfirm?.(Boolean(val))}
            aria-label="Fees received and verified by the registrar"
            className="mt-0.5"
          />
          <span className="text-sm font-medium text-foreground leading-snug">
            Fees received and verified by the registrar
          </span>
        </label>

        {confirmed && (
          <div className="ml-7 flex items-center gap-1.5 text-xs text-success-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Confirmed by {application?.paymentConfirmedBy || 'Sub-Registrar'} on{' '}
              {formatConfirmedDate(application?.paymentConfirmedAt)}
            </span>
          </div>
        )}
      </div>

      {/* Receipt Preview Modal */}
      <Dialog open={previewOpen} onOpenChange={(open) => { if (!open) handleClosePreview(); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              Payment Receipt: {receipt?.fileName}
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px] break-all">
              CID+Hash: {paymentHash || receipt?.fileHash || '—'}
            </DialogDescription>
          </DialogHeader>
          {previewLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" />
              Fetching & verifying receipt from Pinata...
            </div>
          ) : previewData?.objectUrl ? (
            previewData.mimeType?.toLowerCase().includes('pdf') ||
            receipt?.fileName?.toLowerCase().endsWith('.pdf') ? (
              <iframe
                title={receipt?.fileName || 'Payment Receipt'}
                src={`${previewData.objectUrl}#toolbar=0&navpanes=0`}
                className="h-[62vh] w-full rounded border bg-white"
              />
            ) : (
              <img
                src={previewData.objectUrl}
                alt={receipt?.fileName || 'Payment Receipt'}
                className="max-h-[62vh] w-full rounded border bg-slate-900 object-contain"
              />
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
