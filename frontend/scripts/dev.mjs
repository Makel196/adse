import { startPreview } from "./preview-server.mjs";

try {
  await startPreview({ preferredPort: 5173, open: false });
} catch (error) {
  console.error(`ADSE geliştirme sunucusu açılamadı: ${error.message}`);
  process.exitCode = 1;
}
