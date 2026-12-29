import api from "./client";

export const startAIBudgetChat = async () => {
  const res = await api.post("/api/budget-calculation/start-ai-chat");
  return res.data?.data;
};

export const continueAIBudgetChat = async (message, budgetCalculationId) => {
  const res = await api.post("/api/budget-calculation/continue-ai-chat", {
    userMessage: message,
    budgetCalculationId,
  });
  return res.data?.data;
};

export const updateBudgetCalculationName = async (budgetCalculationId, name) => {
  const res = await api.patch(`/api/budget-calculation/${budgetCalculationId}/name`, {
    name,
  });
  return res.data;
};

export const getBudgetConversationStatus = async (budgetCalculationId) => {
  const res = await api.get(`/api/budget-calculation/status/${budgetCalculationId}`);
  return res.data?.data;
};

export const getSavedBudgets = async () => {
  const res = await api.get("/api/budget-calculation/allSaved");
  return res.data;
};


export const getEstimate = async (budgetCalculationId) => {
  const res = await api.post(`/api/budget-calculation/generate-estimate/${budgetCalculationId}`);
  return res.data?.data;
};


export const markBudgetCalculationAsSaved = async (budgetCalculationId, name) => {
  const res = await api.patch(`/api/budget-calculation/${budgetCalculationId}/save/${name}`);
  return res.data?.data;
};

export const getSavedCalculationCount = async () => {
  try {
    const res = await api.get("/api/budget-calculation/allSaved");
    const saved = res.data;

    if (Array.isArray(saved)) {
      return saved.length;
    }

    if (Array.isArray(saved?.data)) {
      return saved.data.length;
    }
    if (Array.isArray(saved?.savedCalculations)) {
      return saved.savedCalculations.length;
    }

    return 0;
  } catch (err) {
    console.error("❌ Failed to fetch saved calculations:", err);
    return 0;
  }
};


export const updateBudgetCalculationAll = async (budgetCalculationId, payload) => {
  const res = await api.put(`/api/budget-calculation/update-all/${budgetCalculationId}`, payload);
  return res.data;
};
