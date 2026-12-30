import { useEffect, useState } from "react";
import { getDocumentPreviewFile } from "../api/api";
import HTGlyph from "./HTGlyph";

async function decodePreview(response, id) {
  const type = response?.type || "";
  if (type.includes("json") || response?.success !== undefined) {
    const payload = type.includes("json") ? JSON.parse(await response.text()) : response;
    if (!payload.success || !payload.data) throw new Error("Preview unavailable");
    const data = payload.data;
    if (data.id != null && String(data.id) !== String(id)) throw new Error("Unexpected document");
    if (data.preview_image) return { url: data.preview_image, type: "image/png" };
    return {
      type: "text",
      text: data.preview_content || "No source preview is available.",
      partial: data.has_more_content ?? !data.has_full_content,
    };
  }
  if (!(response instanceof Blob) || !response.size) throw new Error("Empty file");
  return { type, file: response };
}

export default function PrivateDocumentPreview({ doc, pdfPage = 1 }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    const id = doc.id;
    getDocumentPreviewFile(id, controller.signal)
      .then(response => decodePreview(response, id))
      .then(value => {
        if (controller.signal.aborted) return;
        if (value.file) {
          objectUrl = URL.createObjectURL(value.file);
          setResult({ id, type: value.type, url: objectUrl, download: true });
        } else {
          setResult({ id, ...value });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ id, error: true });
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.id]);

  if (!result || result.id !== doc.id) {
    return <p role="status" className="flex items-center gap-2 p-5">
      <HTGlyph name="loading" className="animate-spin" size={18} />
      Loading document preview…
    </p>;
  }
  if (result.error) return <p role="alert" className="p-4">The file preview could not be loaded.</p>;
  if (result.type === "text") {
    return <div>
      <p className="mb-3 text-sm ht-workspace-muted">
        Source text{result.partial ? " · extracted preview" : ""}
      </p>
      <pre className="max-h-[58vh] overflow-auto whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-5 font-chat text-sm leading-7">
        {result.text}
      </pre>
    </div>;
  }
  return (
    <>
      {result.type === "application/pdf" ? (
        <iframe src={pdfPage === 1 ? result.url : `${result.url}#page=${pdfPage}`}
          title={`Preview of ${doc.name}`}
          className="h-[58vh] w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)]" />
      ) : result.type.startsWith("image/") ? (
        <img src={result.url} alt={doc.name} className="max-h-[58vh] max-w-full object-contain" />
      ) : (
        <p className="py-6">This file can be downloaded for viewing.</p>
      )}
      {result.download && (
        <a className="mt-4 inline-block text-sm ht-workspace-link" href={result.url} download={doc.name}>
          Download source document
        </a>
      )}
    </>
  );
}
