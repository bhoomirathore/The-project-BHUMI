import React, { useState } from 'react';
import { AlertTriangle, Check, Eye, FileText, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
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
  const activePreview = documents.find((d) => d.docId === previewDocId) || null;

  const handleOpen = async (doc) => {
    setPreviewDocId(doc.docId);
    if (!doc.opened) {
      await onOpenDoc?.(doc.docId);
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

      {/* Inline Document Preview */}
      {activePreview && (
        <div className="rounded-lg border bg-card p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Preview: {activePreview.fileName}
            </span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label="Close document preview"
              onClick={() => setPreviewDocId(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          {activePreview.previewUrl ? (
            activePreview.fileName?.toLowerCase().endsWith('.pdf') &&
            activePreview.previewUrl.startsWith('blob:') ? (
              <iframe
                title={activePreview.fileName}
                src={activePreview.previewUrl}
                className="h-64 w-full rounded border bg-white"
              />
            ) : (
              <img
                src={activePreview.previewUrl}
                alt={activePreview.fileName}
                className="max-h-64 w-full rounded border bg-slate-900 object-contain"
              />
            )
          ) : (
            <p className="text-xs text-muted-foreground">
              Document hash: <span className="font-mono">{activePreview.hash}</span>
            </p>
          )}
        </div>
      )}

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
