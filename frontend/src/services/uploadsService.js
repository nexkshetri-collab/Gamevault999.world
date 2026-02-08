// frontend/src/services/uploadsService.js
import api from "@/services/api";

export async function uploadFile(file, uploadType = "qr") {
  const form = new FormData();
  form.append("file", file);
  form.append("upload_type", uploadType);

  // IMPORTANT: do NOT set Content-Type manually for FormData.
  // Browser will set correct boundary automatically.
  const res = await api.post("/uploads", form);

  // Depending on backend, it might be res.data or res
  const payload = res?.data ?? res;
  return payload;
}
