import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import registrarService from '@/services/registrarService';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function validateImageFile(file) {
  if (!file) return 'No file selected.';
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.includes(mime)) {
    return `Unsupported file type (${file.type || 'unknown'}). Only JPG and PNG images are allowed.`;
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Image exceeds the 10 MB maximum file size.';
  }
  return null;
}

function usePersistedPreviewUrl(value) {
  const [resolvedUrl, setResolvedUrl] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const blobUrlRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const cleanup = () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };

    if (!value) {
      cleanup();
      setResolvedUrl(null);
      setPreviewError('');
      setLoadingPreview(false);
      return;
    }

    // If we already have a local preview data URL or blob URL or string URL
    if (typeof value === 'string') {
      setResolvedUrl(value);
      setPreviewError('');
      setLoadingPreview(false);
      return;
    }

    if (value.previewUrl) {
      setResolvedUrl(value.previewUrl);
      setPreviewError('');
      setLoadingPreview(false);
      return;
    }

    // Hydrate from backend Pinata + SHA-256 verified preview endpoint using docId
    if (value.docId) {
      setLoadingPreview(true);
      setPreviewError('');
      registrarService
        .previewDocument(value.docId)
        .then((res) => {
          if (cancelled) {
            URL.revokeObjectURL(res.objectUrl);
            return;
          }
          cleanup();
          blobUrlRef.current = res.objectUrl;
          setResolvedUrl(res.objectUrl);
        })
        .catch((err) => {
          if (!cancelled) {
            setPreviewError(err?.message || 'Failed to load persisted image from Pinata.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingPreview(false);
        });
    }

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [value?.docId, value?.previewUrl, typeof value === 'string' ? value : null]);

  return { resolvedUrl, loadingPreview, previewError };
}

function PhotoCaptureBox({ label, slotKey, documentType, value, onUpload, onRemove }) {
  const [streaming, setStreaming] = useState(false);
  const [camError, setCamError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);

  const { resolvedUrl, loadingPreview, previewError } = usePersistedPreviewUrl(value);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreaming(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const uploadFile = async (file) => {
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setUploadError(validationErr);
      toast.error(validationErr);
      return;
    }
    setUploadError('');
    setUploading(true);
    try {
      await onUpload(slotKey, documentType, file);
    } catch (err) {
      const msg = err?.message || `Failed to upload ${label}.`;
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const startCamera = async () => {
    setCamError('');
    setUploadError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Webcam is not supported in this browser. Please upload a photo instead.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setStreaming(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch (err) {
      setCamError(err?.message || 'Camera unavailable — use Upload Photo instead.');
      stopCamera();
    }
  };

  const snapPhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setUploadError('Failed to capture webcam frame.');
          return;
        }
        const file = new File([blob], `${documentType.toLowerCase()}_${Date.now()}.png`, {
          type: 'image/png',
        });
        uploadFile(file);
      },
      'image/png',
      0.92
    );
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadFile(file);
  };

  const handleClear = async () => {
    setUploadError('');
    setUploading(true);
    try {
      await onRemove(slotKey, documentType);
    } catch (err) {
      const msg = err?.message || `Failed to remove ${label}.`;
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const hasUploaded = Boolean(value);

  return (
    <div className="rounded-lg border bg-background/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        {uploading ? (
          <Badge variant="info" className="text-[10px] gap-1">
            <Loader2 className="h-3 w-3 animate-spin" /> Uploading...
          </Badge>
        ) : hasUploaded ? (
          <Badge variant="success" className="text-[10px]">
            <CheckCircle2 className="mr-1 h-3 w-3" /> Pinata Stored
          </Badge>
        ) : (
          <Badge variant="neutral" className="text-[10px]">Required</Badge>
        )}
      </div>

      {streaming ? (
        <div className="space-y-2">
          <video ref={videoRef} className="h-40 w-full rounded-md bg-black object-cover" muted playsInline />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={snapPhoto} className="flex-1 text-xs">
              Capture Frame
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={stopCamera} className="text-xs">
              Cancel
            </Button>
          </div>
        </div>
      ) : hasUploaded ? (
        <div className="space-y-1.5">
          <div className="relative">
            {loadingPreview ? (
              <div className="flex h-36 w-full items-center justify-center rounded-md border bg-muted/40 text-xs text-muted-foreground">
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Loading from Pinata...
              </div>
            ) : resolvedUrl ? (
              <img src={resolvedUrl} alt={label} className="h-36 w-full rounded-md border object-cover" />
            ) : (
              <div className="flex h-36 w-full items-center justify-center rounded-md border bg-muted/40 px-3 text-center text-xs text-destructive">
                {previewError || 'Preview unavailable'}
              </div>
            )}
            <Button
              type="button"
              size="icon"
              variant="secondary"
              disabled={uploading}
              className="absolute right-1.5 top-1.5 h-7 w-7"
              aria-label={`Remove ${label}`}
              onClick={handleClear}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          {value?.cid && (
            <p className="truncate font-mono text-[10px] text-muted-foreground" title={value.cid}>
              CID: {value.cid}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploading}
              onClick={startCamera}
              className="flex-1 gap-1.5 text-xs"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Use Webcam
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex-1 gap-1.5 text-xs"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Upload Photo
            </Button>
          </div>
          {camError && <p className="text-[11px] text-destructive">{camError}</p>}
        </div>
      )}

      {uploadError && <p className="text-[11px] text-destructive">{uploadError}</p>}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        className="hidden"
        onChange={handleFile}
        aria-label={`Upload ${label}`}
      />
    </div>
  );
}

function SignatureUploadBox({ label, slotKey, documentType, value, onUpload, onRemove }) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef(null);

  const { resolvedUrl, loadingPreview, previewError } = usePersistedPreviewUrl(value);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validationErr = validateImageFile(file);
    if (validationErr) {
      setUploadError(validationErr);
      toast.error(validationErr);
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      await onUpload(slotKey, documentType, file);
    } catch (err) {
      const msg = err?.message || `Failed to upload ${label}.`;
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleClear = async () => {
    setUploadError('');
    setUploading(true);
    try {
      await onRemove(slotKey, documentType);
    } catch (err) {
      const msg = err?.message || `Failed to remove ${label}.`;
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const hasUploaded = Boolean(value);

  return (
    <div className="rounded-lg border bg-background/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        {uploading ? (
          <Badge variant="info" className="text-[10px] gap-1">
            <Loader2 className="h-3 w-3 animate-spin" /> Uploading...
          </Badge>
        ) : hasUploaded ? (
          <Badge variant="success" className="text-[10px]">
            <CheckCircle2 className="mr-1 h-3 w-3" /> Pinata Stored
          </Badge>
        ) : (
          <Badge variant="neutral" className="text-[10px]">Required</Badge>
        )}
      </div>

      {hasUploaded ? (
        <div className="space-y-1.5">
          <div className="relative">
            {loadingPreview ? (
              <div className="flex h-16 w-full items-center justify-center rounded border bg-muted/40 text-xs text-muted-foreground">
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Loading...
              </div>
            ) : resolvedUrl ? (
              <img src={resolvedUrl} alt={label} className="h-16 w-full rounded border bg-white object-contain p-1" />
            ) : (
              <div className="flex h-16 w-full items-center justify-center rounded border bg-muted/40 px-2 text-center text-[11px] text-destructive">
                {previewError || 'Preview unavailable'}
              </div>
            )}
            <Button
              type="button"
              size="icon"
              variant="secondary"
              disabled={uploading}
              className="absolute right-1 top-1 h-6 w-6"
              aria-label={`Clear ${label}`}
              onClick={handleClear}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
          {value?.cid && (
            <p className="truncate font-mono text-[10px] text-muted-foreground" title={value.cid}>
              CID: {value.cid}
            </p>
          )}
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          className="w-full gap-1.5 text-xs"
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Upload Signature Image
        </Button>
      )}

      {uploadError && <p className="text-[11px] text-destructive">{uploadError}</p>}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        className="hidden"
        onChange={handleFile}
        aria-label={`Upload ${label}`}
      />
    </div>
  );
}

export default function StageBiometricsPanel({
  biometrics = {},
  sellerName,
  buyerName,
  onUploadBiometric,
  onRemoveBiometric,
}) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Capture live webcam photos (or upload JPG/PNG) and upload all 4 signature images. All 6 files are pinned to IPFS via Pinata and verified with SHA-256.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PhotoCaptureBox
          label={`Seller Photo (${sellerName || 'Seller'})`}
          slotKey="sellerPhoto"
          documentType="SELLER_PHOTO"
          value={biometrics.sellerPhoto}
          onUpload={onUploadBiometric}
          onRemove={onRemoveBiometric}
        />
        <PhotoCaptureBox
          label={`Buyer Photo (${buyerName || 'Buyer'})`}
          slotKey="buyerPhoto"
          documentType="BUYER_PHOTO"
          value={biometrics.buyerPhoto}
          onUpload={onUploadBiometric}
          onRemove={onRemoveBiometric}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SignatureUploadBox
          label="Seller Signature"
          slotKey="sellerSignature"
          documentType="SELLER_SIGNATURE"
          value={biometrics.sellerSignature}
          onUpload={onUploadBiometric}
          onRemove={onRemoveBiometric}
        />
        <SignatureUploadBox
          label="Buyer Signature"
          slotKey="buyerSignature"
          documentType="BUYER_SIGNATURE"
          value={biometrics.buyerSignature}
          onUpload={onUploadBiometric}
          onRemove={onRemoveBiometric}
        />
        <SignatureUploadBox
          label="Witness 1 Signature"
          slotKey="witness1Signature"
          documentType="WITNESS1_SIGNATURE"
          value={biometrics.witness1Signature}
          onUpload={onUploadBiometric}
          onRemove={onRemoveBiometric}
        />
        <SignatureUploadBox
          label="Witness 2 Signature"
          slotKey="witness2Signature"
          documentType="WITNESS2_SIGNATURE"
          value={biometrics.witness2Signature}
          onUpload={onUploadBiometric}
          onRemove={onRemoveBiometric}
        />
      </div>
    </div>
  );
}
