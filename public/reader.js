import { crlvLayout, documentValues, licenseValues } from "./core.js";
// Os arquivos não saem do navegador durante a leitura.
async function recognize(image) {
  if (!window.Tesseract)
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/ocr/tesseract.min.js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  const worker = await window.Tesseract.createWorker("por", 1, {
    workerPath: location.origin + "/ocr/worker.min.js",
    workerBlobURL: false,
    corePath: location.origin + "/core",
    langPath: location.origin + "/lang",
    cacheMethod: "none",
  });
  try {
    return (await worker.recognize(image)).data.text;
  } finally {
    await worker.terminate();
  }
}
export async function readFile(file, license = false) {
  const parse = license ? licenseValues : documentValues;
  if (file.type !== "application/pdf") return parse(await recognize(file));
  const pdf = await import("/pdf/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf/pdf.worker.min.mjs";
  const doc = await pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  }).promise;
  try {
    const page = await doc.getPage(1);
    const { items } = await page.getTextContent();
    const text = items.map((i) => i.str).join(" ");
    const data = license
      ? licenseValues(items.map((i) => i.str).join("\n"), items)
      : documentValues(text, crlvLayout(items));
    if (
      license
        ? Object.keys(data).length
        : data.plate || data.renavam || data.chassis
    )
      return data;
    const bounds = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: 2000 / Math.max(bounds.width, bounds.height),
    });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return parse(await recognize(canvas));
  } finally {
    await doc.destroy();
  }
}
