import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, Upload, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function PhotoCaptureBox({ label, value, onChange }) {
  const [streaming, setStreaming] = useState(false);
  const [camError, setCamError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreaming(false);
  };

  const startCamera = async () => {
    setCamError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Webcam not available in this browser');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setStreaming(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch (err) {
      setCamError(err?.message || 'Camera unavailable — use file upload.');
      stopCamera();
    }
  };

  const snapPhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 240;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    onChange(canvas.toDataURL('image/png'));
    stopCamera();
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    onChange(url);
  };

  return (
    <div className="rounded-lg border bg-background/40 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        {value ? (
          <Badge variant="success" className="text-[10px]">
            <CheckCircle2 className="mr-1 h-3 w-3" /> Captured
          </Badge>
        ) : (
          <Badge variant="neutral" className="text-[10px]">Required</Badge>
        )}
      </div>

      {streaming ? (
        <div className="space-y-2">
          <video ref={videoRef} className="h-36 w-full rounded-md bg-black object-cover" muted playsInline />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={snapPhoto} className="flex-1 text-xs">
              Capture Frame
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={stopCamera} className="text-xs">
              Cancel
            </Button>
          </div>
        </div>
      ) : value ? (
        <div className="relative">
          <img src={value} alt={label} className="h-36 w-full rounded-md border object-cover" />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-1.5 top-1.5 h-7 w-7"
            aria-label={`Remove ${label}`}
            onClick={() => onChange(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={startCamera} className="flex-1 gap-1.5 text-xs">
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Use Webcam
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              className="flex-1 gap-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload Photo
            </Button>
          </div>
          {camError && <p className="text-[11px] text-warning-foreground">{camError}</p>}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
        aria-label={`Upload ${label}`}
      />
    </div>
  );
}

function SignatureUploadBox({ label, value, onChange }) {
  const fileRef = useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    onChange(url);
  };

  return (
    <div className="rounded-lg border bg-background/40 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">{label}</span>
        {value ? (
          <Badge variant="success" className="text-[10px]">Uploaded</Badge>
        ) : (
          <Badge variant="neutral" className="text-[10px]">Required</Badge>
        )}
      </div>
      {value ? (
        <div className="relative">
          <img src={value} alt={label} className="h-16 w-full rounded border bg-white object-contain p-1" />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-1 top-1 h-6 w-6"
            aria-label={`Clear ${label}`}
            onClick={() => onChange(null)}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full gap-1.5 text-xs"
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Upload Signature Image
        </Button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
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
  onUpdateBiometrics,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Capture live webcam photos (or upload fallback) and collect 4 signature images.
        </p>
        <Badge variant="warning">Simulated for demo</Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PhotoCaptureBox
          label={`Seller Photo (${sellerName || 'Seller'})`}
          value={biometrics.sellerPhoto}
          onChange={(val) => onUpdateBiometrics({ sellerPhoto: val })}
        />
        <PhotoCaptureBox
          label={`Buyer Photo (${buyerName || 'Buyer'})`}
          value={biometrics.buyerPhoto}
          onChange={(val) => onUpdateBiometrics({ buyerPhoto: val })}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SignatureUploadBox
          label="Seller Signature"
          value={biometrics.sellerSignature}
          onChange={(val) => onUpdateBiometrics({ sellerSignature: val })}
        />
        <SignatureUploadBox
          label="Buyer Signature"
          value={biometrics.buyerSignature}
          onChange={(val) => onUpdateBiometrics({ buyerSignature: val })}
        />
        <SignatureUploadBox
          label="Witness 1 Signature"
          value={biometrics.witness1Signature}
          onChange={(val) => onUpdateBiometrics({ witness1Signature: val })}
        />
        <SignatureUploadBox
          label="Witness 2 Signature"
          value={biometrics.witness2Signature}
          onChange={(val) => onUpdateBiometrics({ witness2Signature: val })}
        />
      </div>
    </div>
  );
}
