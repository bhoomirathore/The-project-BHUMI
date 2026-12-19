import React, { useState } from 'react';
import { AlertTriangle, Download, FileCheck2, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { generateRegistryPdf } from '@/utils/registryPdf';

export default function StageDraftPdfPanel({
  application,
  property,
  isFinal = false,
  onSaveDraft,
}) {
  const [generating, setGenerating] = useState(false);
  const draft = application?.draftDocument;

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const { blobUrl, sha256 } = await generateRegistryPdf({
        application,
        property,
        biometrics: application.biometrics || {},
        isFinal,
      });
      await onSaveDraft({ sha256, blobUrl });
    } catch (err) {
      toast.error(err?.message || 'Failed to generate registry PDF.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {isFinal
            ? 'Generate the Final Registry PDF with property details, party photos, signatures, and the confirmed Blockchain Transaction record.'
            : 'Generate a client-side Draft Registry PDF with property details, party photos, signatures, and a DRAFT watermark.'}
        </p>
        {draft && (
          <Badge variant={draft.stale ? 'warning' : 'success'}>
            {draft.stale ? 'Stale — Regeneration Required' : `${isFinal ? 'FINAL' : draft.status || 'DRAFT'} Ready`}
          </Badge>
        )}
      </div>

      {draft?.stale && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Draft document is stale</AlertTitle>
          <AlertDescription className="text-xs">
            Photos or signatures from Stage 3 changed after this PDF was generated. Regenerate the draft before continuing.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={draft && !draft.stale ? 'outline' : 'default'}
          disabled={generating}
          onClick={handleGenerate}
          className="gap-1.5 text-xs"
        >
          {generating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileText className="h-3.5 w-3.5" />
          )}
          {draft
            ? isFinal
              ? 'Regenerate Final Registry PDF'
              : 'Regenerate registry document'
            : isFinal
            ? 'Generate Final Registry PDF'
            : 'Generate registry document'}
        </Button>

        {draft?.blobUrl && (
          <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
            <a href={draft.blobUrl} download={`${application.id}_${isFinal ? 'FINAL' : 'DRAFT'}.pdf`}>
              <Download className="h-3.5 w-3.5" />
              {isFinal ? 'Download Final PDF' : 'Download Draft PDF'}
            </a>
          </Button>
        )}
      </div>

      {draft && (
        <div className="rounded-lg border bg-background/50 p-3 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <FileCheck2 className="h-4 w-4 text-success" />
            SHA-256 Document Hash
          </div>
          <p className="break-all font-mono text-[11px] text-muted-foreground">
            {draft.sha256}
          </p>
          {draft.blobUrl && (
            <iframe
              title="Draft Registry PDF Preview"
              src={draft.blobUrl}
              className="mt-2 h-72 w-full rounded border bg-white"
            />
          )}
        </div>
      )}
    </div>
  );
}
