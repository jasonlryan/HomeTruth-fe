import api from "./client";

// --- Knowledge Base Admin APIs ---
export const getIndexedRecords = async (cursor) => {
  const res = await api.get("/api/documents/knowledge/records", {
    params: cursor == null ? {} : { cursor },
  });
  return res.data;
};

export const addKnowledgeBaseEntry = async (payload) => {
  const res = await api.post("/api/documents/knowledge", payload);
  return res.data;
};

export const getKnowledgeBaseDocuments = async (params = {}) => {
  const queryParams = new URLSearchParams();

  if (params.page) queryParams.append('page', params.page);
  if (params.limit) queryParams.append('limit', params.limit);
  if (params.search) queryParams.append('search', params.search);

  const queryString = queryParams.toString();
  const url = `/api/documents/documents${queryString ? `?${queryString}` : ''}`;

  const res = await api.get(url);
  return res.data;
};

export const getKnowledgeBaseStats = async () => {
  const res = await api.get("/api/documents/knowledge/stats");
  return res.data;
};

export const deleteKnowledgeBaseDocument = async (documentId) => {
  const res = await api.delete(`/api/documents/documents/${documentId}`);
  return res.data;
};

export const getKnowledgeBaseDocumentPreview = async (documentId) => {
  const res = await api.get(`/api/documents/documents/${documentId}/preview`);
  return res.data;
};

export const downloadKnowledgeBaseDocument = async (documentId, signal) => {
  const res = await api.get(`/api/documents/documents/${documentId}/download`, {
    responseType: 'blob', signal,
  });
  return res;
};
