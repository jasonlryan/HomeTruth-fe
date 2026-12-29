import { useEffect, useState } from "react";
import { getKnowledgeBaseDocuments } from "../api/api";

const limit = 10;

export default function useDocumentLibrary(open) {
  const [request, setRequest] = useState({ search: "", page: 1 });
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open) {
      setResult(null);
      return;
    }

    let active = true;
    async function load() {
      try {
        const { data } = await getKnowledgeBaseDocuments({ ...request, limit });
        if (!active) return;
        if (!Array.isArray(data?.documents) || !Number.isSafeInteger(data.total_count) || data.total_count < 0) {
          throw new Error("Invalid document list");
        }
        const pages = Math.max(1, Math.ceil(data.total_count / limit));
        if (request.page > pages) {
          // A deletion can remove the final page while the library is open.
          setRequest(current => current === request ? { ...request, page: pages } : current);
          return;
        }
        setResult({ request, documents: data.documents, total: data.total_count, pages });
      } catch (error) {
        if (active) setResult({ request, error: error?.response?.data?.message || "Failed to load documents." });
      }
    }
    load();
    return () => { active = false; };
  }, [open, request]);

  return {
    documents: result?.documents ?? [],
    documentsLoading: open && result?.request !== request,
    documentsError: result?.error,
    total: result?.total ?? 0,
    totalPages: result?.pages ?? 1,
    currentPage: request.page,
    submittedSearch: request.search,
    search: value => setRequest({ search: value.trim(), page: 1 }),
    setCurrentPage: page => setRequest(current => ({ ...current, page })),
    refresh: () => setRequest(current => ({ ...current })),
  };
}
