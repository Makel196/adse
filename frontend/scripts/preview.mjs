import { findRunningPreview, openBrowser, startPreview } from "./preview-server.mjs";

try {
  const noOpen = process.argv.includes("--no-open");
  const existing = process.argv.includes("--server") ? null : await findRunningPreview();
  if (existing) {
    console.log(`ADSE önizleme zaten açık: ${existing.previewUrl}`);
    if (!noOpen) openBrowser(existing.previewUrl);
  } else {
    await startPreview({ open: !noOpen });
  }
} catch (error) {
  console.error(`ADSE önizleme açılamadı: ${error.message}`);
  process.exitCode = 1;
}
