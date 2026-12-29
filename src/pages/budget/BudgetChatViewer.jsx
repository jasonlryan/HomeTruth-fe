import useSavedItemQuota from "../../hooks/useSavedItemQuota";
import SavedItemLimit from "../../components/SavedItemLimit";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  getBudgetConversationStatus,
  markBudgetCalculationAsSaved,
  updateBudgetCalculationAll,
} from "../../api/api";
export default function BudgetChatViewer() {
  const { id } = useParams();

  const [messages, setMessages] = useState([]);
  const [progress, setProgress] = useState(0);
  const [estimateRange, setEstimateRange] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [draft, setDraft] = useState(null);
  const [editError, setEditError] = useState("");
  const [qaPairs, setQaPairs] = useState([]);
  const [editIndex, setEditIndex] = useState(null);
  const [saveError, setSaveError] = useState("");
  const quota = useSavedItemQuota(setSaveError);

  useEffect(() => {
    const loadConversation = async () => {
      try {
        const res = await getBudgetConversationStatus(id);

        const flat = (res?.chatHistory || []).flatMap(
          ({ createdAt, role, content }) => {
            const time = createdAt
              ? new Date(createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";
            return { role, content, time };
          }
        );

        setMessages(flat);
        setProgress(res?.completionPercentage ?? 0);
        setEstimateRange(
          res?.budgetCalculation?.estimated_monthly_payment_range || ""
        );
        setIsSaved(res?.budgetCalculation?.is_saved ?? false);

        const pairs =
          res?.fieldsWithAnswers?.map((f) => ({
            fieldName: f.fieldName,
            question: f.question,
            answer: f.answer ?? "",
          })) || [];

        setQaPairs(pairs);
      } catch (err) {
        console.error("❌ Failed to load conversation:", err);
      }
    };

    loadConversation();
  }, [id]);

  const handleSave = async () => {
    if (!(await quota.canSave())) return;
    try {
      await markBudgetCalculationAsSaved(id, "Saved Estimate");
      setIsSaved(true);
    } catch (err) {
      quota.handleSaveError(err);
    }
  };
  const handleUpdate = async () => {
    try {
      const updatePayload = draft.reduce((acc, { fieldName, answer }) => {
        acc[fieldName] = answer;
        return acc;
      }, {});
      const response = await updateBudgetCalculationAll(id, updatePayload);
      setQaPairs(draft);
      setProgress(response?.data?.completionPercentage ?? progress);
      setEditIndex(null);
      setDraft(null);
    } catch (err) {
      setEditError("Couldn’t update your answers. Please check them and try again.");
    }
  };

  let progressColor = "bg-red-600";
  if (progress >= 75) progressColor = "bg-green-500";
  else if (progress >= 40) progressColor = "bg-orange-400";

  return (
    <div className="chat-system-font bg-gray-50 px-4 py-4 min-h-screen">
      <div className="max-w-5xl mx-auto w-full relative">
        <div className="bg-white p-4 rounded-xl shadow-sm border mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-gray-900">
                Mortgage Calculations
              </h1>
              <p className="mt-2 text-sm text-gray-600">
                Hi, I'm your mortgage calculator!{" "}
              </p>
              <p className="mt-1 text-sm text-gray-600">
                Let’s work together to estimate what kind of real estate best
                fits your lifestyle and budget. I’m here to help you understand
                what’s affordable and guide you toward smart, confident
                financial decisions.{" "}
              </p>
            </div>
          </div>
        </div>

        <div className="relative w-full mb-4">
          <div className="h-2 bg-gray-200 rounded-full">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${progressColor}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-xs text-black absolute top-[-30px] right-0">
            {`${progress}% complete`}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-4">
          <div className="h-[60vh] overflow-y-auto space-y-4 pb-4">
            {messages.length === 0 ? (
              <p className="text-sm text-gray-500">No messages yet.</p>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`rounded-xl px-4 py-2 text-sm max-w-[70%] whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-gray-200 text-gray-800"
                        : msg.role === "assistant"
                        ? "bg-ht-cyan text-white"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {msg.content}
                    <div className="text-[10px] text-gray-300 mt-1 text-right">
                      {msg.time}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-4">
          <button
            className="bg-ht-cyan text-white px-4 py-2 rounded-md text-sm opacity-60 cursor-not-allowed"
            disabled
          >
            Get my estimate
          </button>
        </div>
        {estimateRange && (
          <>
            <div className="mt-6 p-6 rounded-xl bg-red-100 text-center">
              <h2 className="text-lg font-semibold text-gray-800 mb-2">
                Estimated Monthly Payment Range:
              </h2>
              <div className="text-2xl font-bold text-red-800">
                {estimateRange}
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-4">
              <button
                onClick={handleSave}
                disabled={isSaved}
                className="bg-ht-cyan text-white px-4 py-2 rounded-md text-sm disabled:opacity-50"
              >
                {isSaved ? "Saved" : "Save"}
              </button>
              <button
                onClick={() => { setEditIndex(null); setEditError(""); setDraft(qaPairs); }}
                className="bg-ht-cyan hover:bg-ht-cyan-light text-white px-4 py-2 rounded-md text-sm"
              >
                Edit My Answers
              </button>
            </div>
          </>
        )}

        {saveError && (
          <div className="flex flex-col justify-start items-start mt-4 space-y-1">
            <p className="text-sm text-red-600 font-medium">{saveError}</p>
          </div>
        )}

        <SavedItemLimit quota={quota.reached} onClose={quota.dismiss} />

        {draft && (
          <div className="fixed inset-0 bg-black bg-opacity-40 z-50 backdrop-blur-sm flex items-center justify-center">
            <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full p-6 relative">
              <button
                onClick={() => setDraft(null)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
              <h2 className="text-xl font-bold mb-4">
                Project Estimation Questionnaire
              </h2>
              <div className="max-h-[70vh] overflow-y-auto space-y-4">
                {draft.map((pair, idx) => (
                  <div key={`qa-pair-${idx}-${pair.question?.slice(0, 10)}`} className="border rounded p-3 bg-gray-50">
                    <p className="text-sm font-medium text-gray-700 mb-2">
                      {pair.question}
                    </p>
                    {editIndex === idx ? (
                      <input
                        type="text"
                        className="bg-white border border-gray-300 rounded px-3 py-2 text-sm text-gray-800 w-full"
                        value={pair.answer}
                        onChange={(e) => {
                          const updated = [...draft];
                          updated[idx] = { ...pair, answer: e.target.value };
                          setDraft(updated);
                        }}
                      />
                    ) : (
                      <div className="flex justify-between items-center">
                        <div className="bg-gray-200 text-sm text-gray-800 px-3 py-2 rounded w-full">
                          {pair.answer === "" ? "No answer" : pair.answer}
                        </div>
                        <button
                          className="ml-2 text-ht-cyan text-sm"
                          onClick={() => setEditIndex(idx)}
                        >
                          Edit ✎
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {editError && <p role="alert">{editError}</p>}
              <div className="flex justify-start mt-6 gap-4">
                <button
                  onClick={handleUpdate}
                  className="bg-ht-cyan text-white px-4 py-2 rounded text-sm"
                >
                  Update Estimate
                </button>
                <button
                  onClick={() => setDraft(null)}
                  className="bg-gray-200 text-gray-800 px-4 py-2 rounded text-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
