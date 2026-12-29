import api from "./client";

export const saveNote = async ({ chat_history_id, title }) => {
  const res = await api.post("/api/saved-notes/", {
    chat_history_id,
    title,
  });
  return res.data;
};

export const getSavedNotes = async () => {
  const res = await api.get("/api/saved-notes");
  const notes = res.data?.data?.notes;
  return Array.isArray(notes) ? notes : [];
};

// New API function for all saved items with pagination and search
export const getAllSavedItems = async (params = {}) => {
  const queryParams = new URLSearchParams();

  // Add pagination parameters
  if (params.page) queryParams.append('page', params.page);
  if (params.limit) queryParams.append('limit', params.limit);

  // Add search parameter
  if (params.search) queryParams.append('search', params.search);

  const res = await api.get(`/api/saved-notes/all-saved-items?${queryParams.toString()}`);
  return res.data;
};

export const updateSavedNoteTitle = async (noteId, title) => {
  const res = await api.put(`/api/saved-notes/${noteId}`, { title });
  return res.data;
};
