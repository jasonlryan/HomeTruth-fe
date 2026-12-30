import { surveyTopic } from "../features/surveys/surveyTopic";
import api from "./client";
import { clearLocalInsurerSession } from "../utils/localInsurerSession";

// --- AUTH APIs ---
export const loginUser = async ({ email, password }) => {
  const res = await api.post("/api/auth/login", { email, password });
  clearLocalInsurerSession();

  const token = res.data?.data?.token;
  const userId = res.data?.data?.user?.id;

  if (token) {
    localStorage.setItem("token", token);
  } else {
    console.warn("Token not found in response", res.data);
  }

  if (userId) {
    localStorage.setItem("userId", userId);
  } else {
    console.warn("User ID not found in response", res.data);
  }

  return res.data;
};

export const registerUser = async ({ email, password, confirmPassword, first_name, last_name, home_address }) => {
  // Prepare the payload with only the provided fields
  const payload = {
    email,
    password,
    first_name,
    last_name,
    confirmPassword,
  };

  // Only include home_address if it's provided
  if (home_address !== undefined && home_address !== null && home_address.trim() !== '') {
    payload.home_address = home_address.trim();
  }

  const res = await api.post("/api/auth/register", payload);
  return res.data;
};

export const askPropertySearch = async (message) => {
  const res = await api.post("/api/properties", { message });
  return res.data;
};

export {
  startAIBudgetChat,
  continueAIBudgetChat,
  updateBudgetCalculationName,
  getBudgetConversationStatus,
  getSavedBudgets,
  getEstimate,
  markBudgetCalculationAsSaved,
  getSavedCalculationCount,
  updateBudgetCalculationAll,
} from "./budget";

// --- Quiz APIs ---
export const getQuizQuestions = async () => {
  const res = await api.get("/api/quiz/");
  return res.data;
};

export const getQuizAnswers = async () => {
  const res = await api.get("/api/quiz/withAnswer");
  return res.data;
};

export const updateAllQuizAnswers = async (answers) => {
  const payload = {
    answers: answers.map(({ question, value }) => {
      const entry = { question_id: question.id };

      if (question.type === "multiple_choice" || question.type === "single_choice") {
        entry.option_id = value;
      } else if (question.type === "text" || question.type === "rating") {
        entry.answer = value;
      }

      return entry;
    }),
  };

  return await api.put("/api/quiz-answers/update-All", payload);
};


export const submitQuizAnswer = async (question, answer) => {
  const payload = { question_id: question.id };

  switch (question.type) {
    case "single_choice":
      payload.option_id = answer;
      break;
    case "multiple_choice":
      payload.option_id = answer;
      break;
    case "text":
    case "rating":
      payload.answer = answer;
      break;
    default:
      throw new Error(`Unsupported question type: ${question.type}`);
  }

  return await api.post("/api/quiz-answers/", payload);
};

// --- AI-Chat APIs ---
export const askAIChat = async (
  message,
  conversationId = null,
  searchWeb = false,
  isSaved = false,
  propertyId = null,
  applianceContext = null
) => {
  const res = await api.post("/api/ai_chat/chat", {
    userMessage: message,
    is_saved: isSaved,
    search_web: searchWeb,
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(propertyId ? { propertyId } : {}),
    ...(applianceContext ? { applianceContext } : {}),
  });
  return res.data?.data;
};

export const getAIChatConversations = async () => {
  const conversations = new Map();
  let page = 1;
  let data;
  do {
    const res = await api.get("/api/ai_chat/conversations", { params: { page, limit: 100 } });
    data = res.data?.data ?? res.data;
    for (const conversation of data.conversations || []) {
      conversations.set(conversation.conversation_id, conversation);
    }
    page += 1;
  } while (data.hasMore);
  return { ...data, conversations: Array.from(conversations.values()) };
};

export const getAIChatHistory = async (conversationId) => {
  const messages = new Map();
  let page = 1;
  let data;
  do {
    const res = await api.get("/api/ai_chat/history", {
      params: { conversation_id: conversationId, page, limit: 100 },
    });
    data = res.data?.data || {};
    for (const message of data.conversations?.[conversationId]?.messages || []) {
      messages.set(message.id, message);
    }
    page += 1;
  } while (data.hasMore);
  const raw = Array.from(messages.values());

  raw.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const chats = raw.flatMap(({ id, userMessage, assistantReply, createdAt, actions }) => {
    const time = new Date(createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const out = [];

    if (userMessage) {
      out.push({
        id,
        role: "user",
        content: userMessage,
        time,
        chatHistoryId: id, // Store the backend chat_history_id explicitly
      });
    }
    if (assistantReply) {
      out.push({
        id,
        role: "assistant",
        content: assistantReply,
        actions,
        time,
        chatHistoryId: id, // Store the backend chat_history_id explicitly
      });
    }
    return out;
  });
  return chats;
};



export const saveAIChatConversation = async (conversationId, isSaved = true) => {
  const res = await api.put("/api/ai_chat/toggle-saved", {
    conversation_id: conversationId,
    is_saved: isSaved,
  });
  return res.data;
};


export const saveConversation = async (conversationId) => {
  const res = await api.put("/api/ai_chat/conversation/save", {
    conversation_id: conversationId,
    is_saved: true,
  });
  return res.data;
};

export const deleteAIChatConversation = async (conversationId) => {
  const res = await api.delete(`/api/ai_chat/conversation/${conversationId}`);
  return res.data;
};

export {
  saveNote,
  getSavedNotes,
  getAllSavedItems,
  updateSavedNoteTitle,
} from "./savedItems";

export const askAnonymousAI = async (message, sessionId = null) => {
  const res = await api.post("/api/ai_chat/anonymous", {
    userMessage: message,
    ...(sessionId ? { sessionId } : {}),
  });
  const data = res.data?.data;
  if (!res.data?.success || !data) {
    throw new Error(res.data?.message || "Anonymous chat request failed");
  }
  return data; // { reply, session_id, messageCount, remainingQuestions, conversationEnded }
};

export const claimGuestSession = async (guestSessionId) => {
  const res = await api.post("/api/ai_chat/claim-guest-session", {
    guest_session_id: guestSessionId,
  });
  const data = res.data?.data;
  if (!res.data?.success) {
    throw new Error(res.data?.message || "Failed to claim guest session");
  }
  return data; // { conversation_id, messageCount }
};

export const changePassword = async ({ oldPassword, newPassword, confirmNewPassword }) => {
  const res = await api.patch("/api/auth/change-password", {
    oldPassword,
    newPassword,
    confirmNewPassword,
  });
  return res.data;
};

export const getPreferences = async () => {
  const res = await api.get("/api/profile-preferences");
  return res.data.data;
};

export const savePreferences = async (preferences) => {
  const res = await api.post("/api/profile-preferences/", preferences);
  return res.data;
};


export const getPrivacySettings = async () => {
  const res = await api.get("/api/privacy-settings/");
  return res.data?.data;
};

export const updatePrivacySettings = async (settings) => {
  const res = await api.put("/api/privacy-settings/", settings);
  return res.data;
};

export const resetPrivacySettings = async () => {
  const res = await api.post("/api/privacy-settings/reset");
  return res.data?.data;
};

export const getNotificationSettings = async () => {
  const res = await api.get("/api/notification-settings");
  return res.data?.data;
};

export const updateNotificationSettings = async (settings) => {
  const res = await api.put("/api/notification-settings", settings);
  return res.data;
};

export const getBookmarkedProperties = async () => {
  const res = await api.get("/api/properties/bookmark");
  return res.data?.bookmarks || [];
};

// --- Property Record APIs ---
export const getPropertyRecords = async () => {
  const res = await api.get("/api/property-records");
  return res.data?.data || [];
};

export const createPropertyRecord = async (payload) => {
  const res = await api.post("/api/property-records", payload);
  return res.data?.data;
};

export const updatePropertyRecord = async (propertyId, payload) => {
  const res = await api.patch(`/api/property-records/${propertyId}`, payload);
  return res.data?.data;
};

export const getPropertyTasks = async (propertyId, params = {}) => {
  const queryParams = new URLSearchParams();
  if (params.status) queryParams.append("status", params.status);

  const queryString = queryParams.toString();
  const res = await api.get(
    `/api/property-records/${propertyId}/tasks${queryString ? `?${queryString}` : ""}`
  );
  return res.data?.data || [];
};

export const createPropertyFollowUp = async (propertyId, payload) => {
  const res = await api.post(`/api/property-records/${propertyId}/tasks`, payload);
  return res.data?.data;
};

export const generatePropertyTasks = async (propertyId) => {
  const res = await api.post(`/api/property-records/${propertyId}/tasks/generate`);
  return res.data?.data;
};

export const updatePropertyTaskStatus = async (propertyId, taskId, payload) => {
  const res = await api.patch(
    `/api/property-records/${propertyId}/tasks/${taskId}`,
    payload
  );
  return res.data?.data;
};

// --- Partner Onboarding APIs ---
export const validatePartnerInvite = async (inviteCode) => {
  const res = await api.get(
    `/api/partner-onboarding/invites/${encodeURIComponent(inviteCode)}`
  );
  return res.data?.data;
};

export const recordPartnerInviteView = async (inviteCode) => {
  const res = await api.post(
    `/api/partner-onboarding/invites/${encodeURIComponent(inviteCode)}/view`
  );
  return res.data?.data;
};

export const claimPartnerInvite = async (inviteCode) => {
  const res = await api.post("/api/partner-onboarding/claim", {
    inviteCode,
  });
  return res.data?.data;
};

export const recordPartnerConsents = async (inviteCode, consents) => {
  const res = await api.post("/api/partner-onboarding/consents", {
    inviteCode,
    consents,
  });
  return res.data?.data;
};

export const attachPartnerOnboardingProperty = async (inviteCode, propertyId) => {
  const res = await api.post("/api/partner-onboarding/property", {
    inviteCode,
    propertyId,
  });
  return res.data?.data;
};

export const emitPartnerOnboardingEvent = async (eventName, inviteCode, metadata = {}) => {
  const res = await api.post("/api/partner-onboarding/events", {
    eventName,
    inviteCode,
    metadata,
  });
  return res.data?.data;
};

export const recordPilotDailyActivity = async () => {
  const res = await api.post("/api/partner-onboarding/activity");
  return res.data?.data;
};

// --- Document APIs ---
export const getUserDocuments = async (params = {}) => {
  const queryParams = new URLSearchParams();
  
  // Add pagination parameters
  if (params.page) queryParams.append('page', params.page);
  if (params.limit) queryParams.append('limit', params.limit);
  
  // Add filter parameters
  if (params.category) queryParams.append('category', params.category);
  if (params.status) queryParams.append('status', params.status);
  if (params.search) queryParams.append('search', params.search);
  if (params.sort_by) queryParams.append('sort_by', params.sort_by);
  if (params.sort_order) queryParams.append('sort_order', params.sort_order);
  
  const res = await api.get(`/api/user-documents?${queryParams.toString()}`);
  return res.data;
};

export const deleteDocument = async (documentId) => {
  const res = await api.delete(`/api/user-documents/${documentId}`);
  return res.data;
};

export const uploadDocument = async (formData) => {
  const res = await api.post("/api/user-documents/upload", formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data;
};

export const askDocumentAI = async (documentId, question, signal) => {
  const res = await api.post(`/api/user-documents/${documentId}/chat`, {
    question,
  }, { signal });
  return res.data;
};

// New function to get document chat history
export const getDocumentChatHistory = async (documentId) => {
  const res = await api.get(`/api/user-documents/${documentId}/chat/history`);
  return res.data;
};

// New function to get document chats with pagination
export const getDocumentChats = async (documentId, params = {}) => {
  const queryParams = new URLSearchParams();
  
  if (params.page) queryParams.append('page', params.page);
  if (params.limit) queryParams.append('limit', params.limit);
  if (params.conversation_id) queryParams.append('conversation_id', params.conversation_id);
  
  const res = await api.get(`/api/user-documents/${documentId}/chats?${queryParams.toString()}`);
  return res.data;
};

export const getDocumentPreview = async (documentId) => {
  const res = await api.get(`/api/user-documents/${documentId}/preview`);
  return res.data;
};

export {
  getIndexedRecords,
  addKnowledgeBaseEntry,
  getKnowledgeBaseDocuments,
  getKnowledgeBaseStats,
  deleteKnowledgeBaseDocument,
  getKnowledgeBaseDocumentPreview,
  downloadKnowledgeBaseDocument,
} from "./documentLibrary";

// --- Waitlist API ---
export const joinWaitlist = async ({ email }) => {
  const res = await api.post("/api/waitlist/join", { email });
  return res.data;
};

// --- Admin Dashboard APIs ---
export const getAdminDashboardKPIs = async (period = "30d") => {
  const res = await api.get("/api/admin/dashboard/kpis", { params: { period } });
  return res.data?.data;
};

export const getAdminDashboardChart = async (chartName, period = "30d") => {
  const res = await api.get(`/api/admin/dashboard/charts/${chartName}`, { params: { period } });
  return res.data?.data;
};

export const getAdminDashboardRecent = async (tableName, limit = 10) => {
  const res = await api.get(`/api/admin/dashboard/recent/${tableName}`, { params: { limit } });
  return res.data?.data;
};

export const getAdminPilotCohortReport = async (params = {}) => {
  const res = await api.get("/api/admin/pilot/cohort-report", {
    params,
  });
  return res.data?.data;
};

export const getAdminPartners = async () => {
  const res = await api.get("/api/admin/partner-programmes/partners");
  return res.data?.data || [];
};

export const getAdminPartnerProgrammes = async (params = {}) => {
  const res = await api.get("/api/admin/partner-programmes/programmes", { params });
  return res.data?.data || [];
};

export const createAdminPartnerProgramme = async (payload) => {
  const res = await api.post("/api/admin/partner-programmes/programmes", payload);
  return res.data?.data;
};

export const updateAdminPartnerProgramme = async (programmeId, payload) => {
  const res = await api.patch(
    `/api/admin/partner-programmes/programmes/${programmeId}`,
    payload
  );
  return res.data?.data;
};

export const transitionAdminPartnerProgramme = async (programmeId, status) => {
  const res = await api.post(
    `/api/admin/partner-programmes/programmes/${programmeId}/transitions`,
    { status }
  );
  return res.data?.data;
};

export const getAdminPartnerAccessAssignments = async (programmeId) => {
  const res = await api.get(
    `/api/admin/partner-programmes/programmes/${programmeId}/access-assignments`
  );
  return res.data?.data || [];
};

export const grantAdminPartnerAccess = async (programmeId, payload) => {
  const res = await api.post(
    `/api/admin/partner-programmes/programmes/${programmeId}/access-assignments`,
    payload
  );
  return res.data?.data;
};

export const changeAdminPartnerAccessRole = async (programmeId, accessId, role) => {
  const res = await api.patch(
    `/api/admin/partner-programmes/programmes/${programmeId}/access-assignments/${accessId}`,
    { role }
  );
  return res.data?.data;
};

export const revokeAdminPartnerAccess = async (programmeId, accessId) => {
  const res = await api.post(
    `/api/admin/partner-programmes/programmes/${programmeId}/access-assignments/${accessId}/revoke`
  );
  return res.data?.data;
};

export const getPartnerProgrammes = async () => {
  const res = await api.get("/api/partner/programmes");
  return res.data?.data || [];
};

export const getPartnerProgrammeAccessStatus = async () => {
  const res = await api.get("/api/partner/programmes/access-status");
  return Boolean(res.data?.data?.hasAccess);
};

export const getPartnerProgramme = async (programmeId) => {
  const res = await api.get(`/api/partner/programmes/${programmeId}`);
  return res.data?.data;
};

export const getPartnerProgrammeAudit = async (programmeId) => {
  const res = await api.get(`/api/partner/programmes/${programmeId}/audit-events`);
  return res.data?.data || [];
};

// --- Admin Data Access APIs ---
export const getAdminUsers = async (params = {}) => {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.append("page", params.page);
  if (params.limit) queryParams.append("limit", params.limit);
  if (params.search) queryParams.append("search", params.search);
  if (params.plan_type) queryParams.append("plan_type", params.plan_type);
  if (params.sort_by) queryParams.append("sort_by", params.sort_by);
  if (params.sort_order) queryParams.append("sort_order", params.sort_order);
  const res = await api.get(`/api/admin/users?${queryParams.toString()}`);
  return res.data;
};

export const getAdminUserDetail = async (userId) => {
  const res = await api.get(`/api/admin/users/${userId}`);
  return res.data?.data;
};

export const exportAdminUsers = async (params = {}) => {
  const queryParams = new URLSearchParams();
  if (params.format) queryParams.append("format", params.format);
  if (params.search) queryParams.append("search", params.search);
  if (params.plan_type) queryParams.append("plan_type", params.plan_type);
  const res = await api.get(`/api/admin/users/export?${queryParams.toString()}`, {
    responseType: params.format === "csv" ? "blob" : "json",
  });
  return res;
};

// --- Public Article APIs (no auth) ---
export const getPublicArticles = async (params = {}) => {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.append("page", params.page);
  if (params.limit) queryParams.append("limit", params.limit);
  if (params.category) queryParams.append("category", params.category);
  const res = await api.get(`/api/articles?${queryParams.toString()}`);
  return res.data;
};

export const getPublicArticleBySlug = async (slug) => {
  const res = await api.get(`/api/articles/${slug}`);
  return res.data;
};

// --- Admin Article APIs ---
export const getAdminArticles = async (params = {}) => {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.append("page", params.page);
  if (params.limit) queryParams.append("limit", params.limit);
  if (params.search) queryParams.append("search", params.search);
  if (params.category) queryParams.append("category", params.category);
  if (params.status) queryParams.append("status", params.status);
  const res = await api.get(`/api/admin/articles?${queryParams.toString()}`);
  return res.data;
};

export const getAdminArticle = async (id) => {
  const res = await api.get(`/api/admin/articles/${id}`);
  return res.data;
};

export const createArticle = async (formData) => {
  const res = await api.post("/api/admin/articles", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
};

export const updateArticle = async (id, formData) => {
  const res = await api.put(`/api/admin/articles/${id}`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
};

export const deleteArticle = async (id) => {
  const res = await api.delete(`/api/admin/articles/${id}`);
  return res.data;
};

export const publishArticle = async (id) => {
  const res = await api.patch(`/api/admin/articles/${id}/publish`);
  return res.data;
};

export const unpublishArticle = async (id) => {
  const res = await api.patch(`/api/admin/articles/${id}/unpublish`);
  return res.data;
};

export default api;

export const getPartnerEvidence = async (programmeId, params = {}) => {
  const res = await api.get(`/api/partner/programmes/${programmeId}/evidence`, { params });
  return res.data?.data;
};

export const getPartnerEvidenceDefinitions = async (programmeId) => {
  const res = await api.get(`/api/partner/programmes/${programmeId}/evidence/definitions`);
  return res.data?.data;
};

export const exportPartnerEvidence = async (programmeId, params = {}) => {
  const res = await api.get(`/api/partner/programmes/${programmeId}/evidence/export`, { params });
  return res.data;
};
// Authenticated preview payload: JSON text/image or raw file bytes.
export const getDocumentPreviewFile = async (documentId, signal) => {
  const res = await api.get(`/api/user-documents/${documentId}/preview`, { responseType: 'blob', signal });
  return res.data;
};

export const getUserDocumentRecord = async (id, signal) => {
  const res = await api.get(`/api/user-documents/${encodeURIComponent(id)}`, { signal });
  return res.data;
};
// Selected-home physical records (HT-341). These endpoints require the HT-341 backend.
const itemPath = homeId => `/api/property-records/${homeId}/items`;
export const getHomeItems = async homeId => (await api.get(itemPath(homeId))).data.data;
export const getHomeItem = async (homeId, itemId) => (await api.get(`${itemPath(homeId)}/${itemId}`)).data.data;
export const createHomeItem = async (homeId, payload) => (await api.post(itemPath(homeId), payload)).data.data;
export const updateHomeItem = async (homeId, itemId, payload) => (await api.patch(`${itemPath(homeId)}/${itemId}`, payload)).data.data;
export const identifyHomeItem = async (homeId, formData) => (await api.post(`${itemPath(homeId)}/identify`, formData)).data.data;
export const keepVaultManual = async (homeId, itemId, payload) => (await api.post(`${itemPath(homeId)}/${itemId}/vault-manual`, payload)).data.data;
const manufacturerManualPath = (homeId, itemId) => `${itemPath(homeId)}/${itemId}/manufacturer-manual`;
export const checkManufacturerManual = async (homeId, itemId) => (await api.get(manufacturerManualPath(homeId, itemId))).data.data;
export const registerManufacturerManual = async (homeId, itemId, payload) => (await api.post(manufacturerManualPath(homeId, itemId), payload)).data.data;
export const attachItemEvidence = async (homeId, itemId, payload) => (await api.post(`${itemPath(homeId)}/${itemId}/evidence`, payload)).data.data;
export const detachItemEvidence = async (homeId, itemId, evidenceId) => (await api.delete(`${itemPath(homeId)}/${itemId}/evidence/${evidenceId}`)).data.data;
export const findItemManual = async (homeId, itemId, requestKey) => (await api.post(`${itemPath(homeId)}/${itemId}/manual-search`, {requestKey}, {timeout:110000})).data.data;
export const getApplianceAgentResult = async (homeId,itemId) => (await api.get(`${itemPath(homeId)}/${itemId}/agent/latest`)).data.data;
export const saveAgentManual = async (homeId,itemId,runId,candidateIndex) => (await api.post(`${itemPath(homeId)}/${itemId}/agent/${runId}/save-manual`,{candidateIndex,confirmed:true},{timeout:110000})).data.data;
export const askItemAI = async (homeId, itemId, payload) => (await api.post(`${itemPath(homeId)}/${itemId}/ask`, payload)).data.data;
export const getItemAnswers = async (homeId,itemId) => (await api.get(`${itemPath(homeId)}/${itemId}/answers`)).data.data;
export const saveItemAnswer = async (homeId,itemId,token) => (await api.post(`${itemPath(homeId)}/${itemId}/answers`,{token})).data.data;
export const deleteItemAnswer = async (homeId,itemId,answerId) => (await api.delete(`${itemPath(homeId)}/${itemId}/answers/${answerId}`)).data.data;

export const getItemEvidenceFile = async (homeId,itemId,evidenceId) => (await api.get(`${itemPath(homeId)}/${itemId}/evidence/${evidenceId}/file`,{responseType:'blob'})).data;


export const getSurveyPdfPage = async (documentId, page, signal) => {
  const res = await api.get(`/api/user-documents/${encodeURIComponent(documentId)}/pdf-page`, { params: { page }, signal });
  return res.data?.data;
};

export const getFollowUpPassage = async (propertyId, taskId, signal) => {
  const res = await api.get(`/api/property-records/${encodeURIComponent(propertyId)}/tasks/${encodeURIComponent(taskId)}/passage`, { signal });
  return res.data?.data;
};

const investorPortfolioPath = "/api/admin/investor-demo/portfolio";

export async function getInvestorPortfolio(params, signal) {
  const response = await api.get(investorPortfolioPath, { baseURL: "", params, signal });
  return response.data?.data;
}

export async function getInvestorProperty(id, signal) {
  const response = await api.get(`${investorPortfolioPath}/${encodeURIComponent(id)}`, { baseURL: "", signal });
  return response.data?.data;
}

export async function downloadInvestorPortfolio(format) {
  const response = await api.get(`${investorPortfolioPath}/export`, {
    baseURL: "", params: { format }, responseType: "blob",
  });
  return response.data;
}

export async function downloadInvestorLedger(id) {
  const response = await api.get(`${investorPortfolioPath}/${encodeURIComponent(id)}/ledger/export`, {
    baseURL: "", responseType: "blob",
  });
  return response.data;
}

const demoKnowledgePath = "/api/admin/investor-demo/knowledge";

export async function getDemoKnowledge(params, signal) {
  const response = await api.get(demoKnowledgePath, { baseURL: "", params, signal });
  return response.data.data;
}

export async function getDemoKnowledgeDocument(id, signal) {
  const response = await api.get(`${demoKnowledgePath}/${encodeURIComponent(id)}`, { baseURL: "", signal });
  return response.data.data;
}

export async function quoteRequest(propertyId, taskId, action = 'read', body = {}) {
  const path = `/api/property-records/${encodeURIComponent(propertyId)}/tasks/${encodeURIComponent(taskId)}/quote-request`;
  const response = action === 'read' ? await api.get(path) : action === 'save' ? await api.put(path, body) : await api.post(`${path}/${action}`, body);
  return response.data.data;
}

export const appendItemVisit = async (homeId, itemId, payload) => (await api.post(`${itemPath(homeId)}/${itemId}/visits`, payload)).data.data;

export const resolveApplianceQuestion = async (homeId, payload) => (await api.post(`${itemPath(homeId)}/assistance`, payload, {timeout:60000})).data.data;

export const getSurveyFindings = async (scope = {}) => {
  const { propertyId, documentId, question } = scope;
  const topic = surveyTopic(question);
  const res = await api.get("/api/user-documents/survey-findings", { params: { propertyId, documentId, ...(topic ? { topic } : {}) } });
  return res.data?.data;
};

export const resumeSurveyQuestion = async (question, chatHistoryId, scope) => {
  const res = await api.post("/api/ai_chat/chat", { userMessage:question, surveyContext:{...scope,chatHistoryId} });
  return res.data?.data?.surveyResult;
};

export const resumeHomeQuestion = async (question, chatHistoryId, conversationId, propertyId) => {
  const res = await api.post("/api/ai_chat/chat", {
    userMessage: question,
    search_web: false,
    homeContext: { chatHistoryId },
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(propertyId ? { propertyId } : {}),
  });
  return res.data?.data;
};


// Handover responses are always read under the current authenticated identity.
const handoverPath = (propertyId) =>
  `/api/property-records/${encodeURIComponent(propertyId)}/handover`;
export async function getHandoverWorkspace(
  propertyId,
  signal,
  recipientUserId,
) {
  return (
    await api.get(`${handoverPath(propertyId)}/workspace`, {
      signal,
      params: recipientUserId ? { recipientUserId } : undefined,
    })
  ).data.data;
}
export async function previewHandover(propertyId, selection, signal) {
  return (
    await api.post(`${handoverPath(propertyId)}/preview`, selection, { signal })
  ).data.data;
}
export async function createHandoverOffer(propertyId, selection) {
  return (await api.post(`${handoverPath(propertyId)}/offers`, selection)).data
    .data;
}
export async function readHandoverOffer(propertyId, offerId, signal) {
  return (
    await api.get(
      `${handoverPath(propertyId)}/offers/${encodeURIComponent(offerId)}/read`,
      { signal },
    )
  ).data.data;
}
export async function acceptHandoverOffer(propertyId, offerId, idempotencyKey) {
  return (
    await api.post(
      `${handoverPath(propertyId)}/offers/${encodeURIComponent(offerId)}/accept`,
      { idempotencyKey },
    )
  ).data.data;
}
export async function withdrawHandoverOffer(
  propertyId,
  offerId,
  idempotencyKey,
) {
  return (
    await api.post(
      `${handoverPath(propertyId)}/offers/${encodeURIComponent(offerId)}/withdraw`,
      { idempotencyKey },
    )
  ).data.data;
}

export async function downloadHandoverDocument(propertyId, offerId, fieldId) {
  return (
    await api.get(
      `${handoverPath(propertyId)}/offers/${encodeURIComponent(offerId)}/documents/${encodeURIComponent(fieldId)}`,
      { responseType: "blob" },
    )
  ).data;
}
export async function authoriseOwnHandover(propertyId, idempotencyKey) {
  return (
    await api.post(`${handoverPath(propertyId)}/authority`, {
      idempotencyKey,
      purpose: "home_handover",
      scope: "own_attestation",
      acknowledge: true,
    })
  ).data.data;
}
export async function releaseHandoverDocument(
  propertyId,
  fieldId,
  recipientUserId,
  idempotencyKey,
) {
  return (
    await api.post(
      `${handoverPath(propertyId)}/fields/${encodeURIComponent(fieldId)}/release`,
      {
        idempotencyKey,
        recipientUserId,
        purpose: "home_handover",
        controller: true,
        onwardAuthority: true,
        thirdPartyReviewed: true,
      },
    )
  ).data.data;
}

export async function approveHandoverField(
  propertyId,
  fieldId,
  recipientUserId,
  idempotencyKey,
) {
  return (
    await api.post(
      `${handoverPath(propertyId)}/fields/${encodeURIComponent(fieldId)}/approve`,
      { idempotencyKey, recipientUserId, purpose: "home_handover" },
    )
  ).data.data;
}

export const resumeConcernQuestion = async (question, chatHistoryId, conversationId, propertyId, concernId) => {
  const response = await api.post('/api/ai_chat/chat', {
    userMessage: question,
    search_web: false,
    concernContext: { chatHistoryId, ...(concernId ? { concernId } : {}) },
    ...(conversationId ? { conversation_id: conversationId } : {}),
    ...(propertyId ? { propertyId } : {}),
  });
  return response.data?.data;
};

// A reported acquisition belongs to a home; attaching paperwork is a later write.
export const getPropertyPurchases = async propertyId => {
  const res = await api.get(`/api/property-records/${encodeURIComponent(propertyId)}/purchases`);
  return res.data?.data?.purchases || [];
};
export const createPropertyPurchase = async (propertyId, payload) => {
  const res = await api.post(`/api/property-records/${encodeURIComponent(propertyId)}/purchases`, payload);
  return res.data?.data?.purchase;
};
export const updatePropertyPurchase = async (propertyId, purchaseId, payload) => {
  const res = await api.patch(`/api/property-records/${encodeURIComponent(propertyId)}/purchases/${encodeURIComponent(purchaseId)}`, payload);
  return res.data?.data?.purchase;
};

export async function repairRecord(home, task, body) {
  const base = "/api/property-records/" + encodeURIComponent(home);
  const path = base + "/tasks/" + encodeURIComponent(task) + "/works";
  if (body?.action === "review") {
    const { concernId, review } = body;
    await api.post(base + "/concerns" + (concernId ? "/" + encodeURIComponent(concernId) + "/associations" : ""), review);
    return (await api.get(path)).data.data;
  }
  return (await (body ? api.post(path, body) : api.get(path))).data.data;
}

export const listRecommendations = async home =>
  (await api.get(`/api/property-records/${home}/recommendations`)).data.data;
export const reviewRecommendation = async (home,id,decision) =>
  (await api.post(`/api/property-records/${home}/recommendations/${id}/decision`,decision)).data.data;
export const retryRecommendationScan = async (home,id) =>
  (await api.post(`/api/property-records/${home}/recommendation-sources/${id}/retry`)).data.data;
