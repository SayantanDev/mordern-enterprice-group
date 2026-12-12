"use client";

function collectDocumentStyles(): string {
  const parts: string[] = [];
  for (let i = 0; i < document.styleSheets.length; i++) {
    const sheet = document.styleSheets[i];
    try {
      const rules = sheet.cssRules;
      for (let j = 0; j < rules.length; j++) {
        const rule = rules[j];
        if (
          typeof CSSMediaRule !== "undefined" &&
          rule instanceof CSSMediaRule &&
          rule.conditionText?.toLowerCase().includes("print")
        ) {
          continue;
        }
        parts.push(rule.cssText);
      }
    } catch {
      // Cross-origin stylesheet; skip
    }
  }
  return parts.join("\n").replace(/\]\]>/g, "]]]]><![CDATA[>");
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function inlineImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:")) return;
      try {
        const res = await fetch(src);
        if (!res.ok) return;
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Failed to read image"));
          reader.readAsDataURL(blob);
        });
        if (dataUrl) img.setAttribute("src", dataUrl);
      } catch {
        // Keep original src if fetch fails
      }
    })
  );
}

function buildPdfFromJpeg(
  jpegBytes: Uint8Array,
  imgWidthPx: number,
  imgHeightPx: number
): Blob {
  // A4 portrait in PDF points (72 pt/inch): 595.28 x 841.89
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 20;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;

  const scale = Math.min(maxW / imgWidthPx, maxH / imgHeightPx);
  const drawW = imgWidthPx * scale;
  const drawH = imgHeightPx * scale;
  const x = (pageW - drawW) / 2;
  const y = pageH - margin - drawH;

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const startObj = (id: number) => {
    offsets[id] = byteLen;
    pushStr(`${id} 0 obj\n`);
  };

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  startObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(
      2
    )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(
    2
  )} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  startObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefOffset = byteLen;
  pushStr(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const merged = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return new Blob([merged], { type: "application/pdf" });
}

export async function downloadBillPdf(
  elementId: string,
  fileName: string
): Promise<void> {
  const source = document.getElementById(elementId);
  if (!source) {
    window.print();
    return;
  }

  const width = Math.max(source.scrollWidth, source.clientWidth, 760);
  const height = Math.max(source.scrollHeight, source.clientHeight, 400);

  const clone = source.cloneNode(true) as HTMLElement;
  clone.style.width = `${width}px`;
  clone.style.margin = "0";
  clone.style.backgroundColor = "#ffffff";
  await inlineImages(clone);

  const wrapper = document.createElement("div");
  wrapper.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  wrapper.style.width = `${width}px`;
  wrapper.style.background = "#ffffff";
  wrapper.style.color = "#000000";
  wrapper.style.fontFamily =
    getComputedStyle(document.body).fontFamily || "Arial, sans-serif";
  wrapper.appendChild(clone);

  const styles = collectDocumentStyles();
  const serializedHtml = new XMLSerializer().serializeToString(wrapper);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><style><![CDATA[${styles}]]></style><foreignObject width="100%" height="100%">${serializedHtml}</foreignObject></svg>`;

  const svgBytes = new TextEncoder().encode(svg);
  const svgUrl = `data:image/svg+xml;base64,${uint8ToBase64(svgBytes)}`;

  const triggerDownload = (blob: Blob) => {
    const safeName = (fileName || "bill").replace(/[^a-zA-Z0-9_-]+/g, "_");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("SVG render failed"));
      image.src = svgUrl;
    });

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.95);
    const base64 = jpegDataUrl.split(",")[1];
    const binStr = atob(base64);
    const jpegBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      jpegBytes[i] = binStr.charCodeAt(i);
    }

    const pdfBlob = buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
    triggerDownload(pdfBlob);
  } catch {
    // Fallback: render plain text lines onto canvas and still download a PDF directly
    const canvas = document.createElement("canvas");
    canvas.width = 1190;
    canvas.height = 1684;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000000";
    ctx.font = "20px monospace";
    const lines = (source.innerText || "").split(/\r?\n/).filter(Boolean);
    let y = 50;
    for (const line of lines) {
      if (y > canvas.height - 40) break;
      ctx.fillText(line.slice(0, 100), 40, y);
      y += 28;
    }
    const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const base64 = jpegDataUrl.split(",")[1];
    const binStr = atob(base64);
    const jpegBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      jpegBytes[i] = binStr.charCodeAt(i);
    }
    const pdfBlob = buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
    triggerDownload(pdfBlob);
  }
}
