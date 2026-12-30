export function downloadKnowledgeText(blob, title) {
  if (!(blob instanceof Blob) || !/^text\/plain(?:;|$)/i.test(blob.type) || !blob.size) {
    throw new Error("Document text unavailable.");
  }
  const stem = (title || "").replace(/[<>:"/\\|?*]/g, "-").trim().slice(0, 100);
  const link = document.createElement("a");
  link.download = (stem || "knowledge") + ".txt";
  link.href = URL.createObjectURL(blob);
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }
}
