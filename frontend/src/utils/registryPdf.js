import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

async function embedImageSafe(pdfDoc, source) {
  if (!source) return null;
  try {
    let bytes;
    let hint = '';

    if (typeof source === 'string') {
      hint = source;
      const res = await fetch(source);
      bytes = await res.arrayBuffer();
    } else if (source.previewUrl) {
      hint = source.mimeType || source.previewUrl;
      const res = await fetch(source.previewUrl);
      bytes = await res.arrayBuffer();
    } else if (source.docId) {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
      let token = null;
      try {
        const session = sessionStorage.getItem('bhumi_session');
        if (session) token = JSON.parse(session)?.token || null;
      } catch {
        token = null;
      }
      const res = await fetch(
        `${baseUrl}/registrar/documents/${encodeURIComponent(source.docId)}/preview`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (!res.ok) return null;
      hint = res.headers.get('content-type') || source.mimeType || '';
      bytes = await res.arrayBuffer();
    } else {
      return null;
    }

    if (hint.includes('png')) {
      return await pdfDoc.embedPng(bytes);
    }
    if (hint.includes('jpeg') || hint.includes('jpg')) {
      return await pdfDoc.embedJpg(bytes);
    }
    try {
      return await pdfDoc.embedPng(bytes);
    } catch {
      return await pdfDoc.embedJpg(bytes);
    }
  } catch {
    return null;
  }
}

export async function computeSha256Hex(uint8Array) {
  const hashBuffer = await crypto.subtle.digest('SHA-256', uint8Array);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return '0x' + hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function generateRegistryPdf({
  application,
  property,
  biometrics = {},
  isFinal = false,
}) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const { width, height } = page.getSize();
  const watermarkText = isFinal ? 'FINAL RECORD' : 'DRAFT';

  // Watermark
  page.drawText(watermarkText, {
    x: width / 2 - (isFinal ? 160 : 110),
    y: height / 2 - 40,
    size: isFinal ? 52 : 76,
    font: fontBold,
    color: isFinal ? rgb(0.1, 0.55, 0.35) : rgb(0.85, 0.25, 0.2),
    opacity: 0.14,
    rotate: degrees(35),
  });

  let y = height - 48;
  const left = 48;

  // Header
  page.drawText('PROJECT B.H.U.M.I — DIGITAL LAND REGISTRY', {
    x: left,
    y,
    size: 14,
    font: fontBold,
    color: rgb(0.12, 0.12, 0.16),
  });
  y -= 18;
  page.drawText(
    isFinal
      ? `Official Demo Registry Certificate (${application.registryNumber || 'FINAL'})`
      : 'Draft Registry Document (For Verification Only — Demo Data)',
    {
      x: left,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.35, 0.35, 0.4),
    }
  );
  y -= 14;
  page.drawLine({
    start: { x: left, y },
    end: { x: width - left, y },
    thickness: 1,
    color: rgb(0.8, 0.8, 0.85),
  });

  // Details block
  y -= 24;
  const areaHa = property?.areaSqFt
    ? (property.areaSqFt * 0.0000092903).toFixed(4)
    : '—';
  const rows = [
    ['Application ID', application.id],
    ['Property ID', application.propertyId],
    ['Parcel / Plot', `${application.plotNumber || property?.plotNumber || '—'} (Khasra: ${application.khasraNumber || property?.khasraNumber || '—'})`],
    ['Location', property ? `${property.village}, ${property.tehsil}, ${property.district}` : 'Pasaiya, Berasia, Bhopal'],
    ['Area', property?.areaSqFt ? `${areaHa} ha (${property.areaSqFt.toLocaleString('en-IN')} sq. ft)` : '—'],
    ['Seller (Current Owner)', application.sellerName || '—'],
    ['Buyer (Transferee)', application.buyerName || '—'],
    ['Document Status', isFinal ? 'FINAL' : 'DRAFT (WATERMARKED)'],
  ];

  for (const [k, v] of rows) {
    page.drawText(`${k}:`, { x: left, y, size: 9.5, font: fontBold, color: rgb(0.25, 0.25, 0.3) });
    page.drawText(String(v || '—'), { x: left + 150, y, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.12) });
    y -= 18;
  }

  // Photos section
  y -= 14;
  page.drawText('Verified Party Photos', {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.12, 0.16),
  });
  y -= 92;

  const photoSpecs = [
    { label: `Seller: ${application.sellerName || ''}`, url: biometrics.sellerPhoto, x: left },
    { label: `Buyer: ${application.buyerName || ''}`, url: biometrics.buyerPhoto, x: left + 180 },
  ];

  for (const spec of photoSpecs) {
    page.drawRectangle({
      x: spec.x,
      y,
      width: 110,
      height: 80,
      borderColor: rgb(0.7, 0.7, 0.75),
      borderWidth: 1,
    });
    const img = await embedImageSafe(pdfDoc, spec.url);
    if (img) {
      page.drawImage(img, { x: spec.x + 2, y: y + 2, width: 106, height: 76 });
    } else {
      page.drawText('Photo attached', { x: spec.x + 18, y: y + 36, size: 8, font: fontRegular, color: rgb(0.45, 0.45, 0.5) });
    }
    page.drawText(spec.label, { x: spec.x, y: y - 12, size: 8, font: fontRegular, color: rgb(0.3, 0.3, 0.35) });
  }

  // Signatures section
  y -= 42;
  page.drawText('Signatures', {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: rgb(0.12, 0.12, 0.16),
  });
  y -= 64;

  const sigSpecs = [
    { label: 'Seller Signature', url: biometrics.sellerSignature, x: left },
    { label: 'Buyer Signature', url: biometrics.buyerSignature, x: left + 128 },
    { label: 'Witness 1 Signature', url: biometrics.witness1Signature, x: left + 256 },
    { label: 'Witness 2 Signature', url: biometrics.witness2Signature, x: left + 384 },
  ];

  for (const spec of sigSpecs) {
    page.drawRectangle({
      x: spec.x,
      y,
      width: 112,
      height: 50,
      borderColor: rgb(0.7, 0.7, 0.75),
      borderWidth: 1,
    });
    const img = await embedImageSafe(pdfDoc, spec.url);
    if (img) {
      page.drawImage(img, { x: spec.x + 2, y: y + 2, width: 108, height: 46 });
    } else {
      page.drawText('Signed (demo)', { x: spec.x + 22, y: y + 22, size: 8, font: fontRegular, color: rgb(0.45, 0.45, 0.5) });
    }
    page.drawText(spec.label, { x: spec.x, y: y - 12, size: 7.5, font: fontRegular, color: rgb(0.3, 0.3, 0.35) });
  }

  // Blockchain Verification Record (when anchored / final)
  const bc = application.blockchainRecord || {};
  const txHash = application.txHash || bc.txHash;
  if (isFinal || txHash) {
    y -= 36;
    page.drawText('Blockchain Verification Record', {
      x: left,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.08, 0.42, 0.25),
    });
    y -= 16;
    const bcRows = [
      ['Network', bc.networkName || 'Ethereum Sepolia'],
      ['Transaction Hash', txHash || '—'],
      ['Block Number', bc.blockNumber != null ? String(bc.blockNumber) : '—'],
      ['Contract Address', bc.contractAddress || '—'],
      ['Anchored Doc Hash', bc.docHash || '—'],
      ['Gas Used', bc.gasUsed ? String(bc.gasUsed) : '—'],
    ];
    for (const [k, v] of bcRows) {
      page.drawText(`${k}:`, { x: left, y, size: 8.5, font: fontBold, color: rgb(0.25, 0.25, 0.3) });
      page.drawText(String(v || '—'), { x: left + 125, y, size: 8, font: fontRegular, color: rgb(0.1, 0.1, 0.12) });
      y -= 14;
    }
  }

  // Footer
  page.drawText(
    `Generated: ${new Date().toLocaleString('en-IN')} · Demo data, not an official government record`,
    {
      x: left,
      y: 36,
      size: 8,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.5),
    }
  );

  const bytes = await pdfDoc.save();
  const sha256 = await computeSha256Hex(bytes);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  return { bytes, blobUrl, sha256 };
}
