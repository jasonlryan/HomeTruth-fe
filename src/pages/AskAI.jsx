import SourceReview from "../components/SourceReview";
import ConcernAskAction, { concernAction } from '../components/ConcernAskAction';
import { readQuestionHandoff } from "../utils/questionHandoff";
import HandoverAskAction, { handoverAction } from '../components/HandoverAskAction';
import HomeAskAction, { homeAction } from '../components/HomeAskAction';
import SurveyAskAction, { surveyAction } from "../features/surveys/SurveyAskAction";
import GuestClaimRecovery from "../components/GuestClaimRecovery";
import { useAuth } from "../context/AuthContext";
import ManualAskAction from "../features/items/ManualAskAction";
import { isManualAction, manualScopeFor, manualScopeForRequest, localManualAskEnabled, readManualContext, rememberManualContext } from "../features/items/manualAskContext";
import HTGlyph from "../components/HTGlyph";
import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import PageTitle from "../components/PageTitle";
import { HTIcon } from "../components/homepage/HomeTruth";
import {
  askAIChat,
  getAIChatConversations,
  getAIChatHistory,
  saveAIChatConversation,
  getSavedNotes,
  getAllSavedItems,
  saveNote,
  deleteAIChatConversation,
} from "../api/api";
import {
  FREE_TIER_LIMITS,
  PAYWALL_MODAL_TYPES,
  SAVE_ACTION_TYPES,
  getSaveGateDecision,
  getSavedItemsCountFromResponse,
  isLimitErrorMessage,
} from "../utils/saveGating";

const getPropertyContextFromLocation = (location) => {
  const params = new URLSearchParams(location.search || "");
  const rawPropertyId = location.state?.propertyId ?? params.get("propertyId");
  const propertyId = Number.parseInt(rawPropertyId, 10);

  if (!Number.isInteger(propertyId) || propertyId <= 0) return null;

  return {
    id: propertyId,
    label:
      location.state?.propertyLabel ||
      params.get("propertyLabel") ||
      `Property ${propertyId}`,
  };
};

function PropertyContextNotice({ context, onClear }) {
  if (!context) return null;

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-gray-700">
      <div className="min-w-0">
        <span className="font-medium text-ht-dark">Using property context</span>
        <span className="mx-2 text-gray-300">|</span>
        <span className="break-words text-gray-600">{context.label}</span>
      </div>
      <button
        type="button"
        onClick={onClear}
        className="rounded-md px-2 py-1 text-xs font-medium text-ht-cyan hover:bg-white"
      >
        Clear and start new chat
      </button>
    </div>
  );
}

function moveConversation(pane, top, frameRef) {
  cancelAnimationFrame(frameRef.current);
  const target = Math.min(top, pane.scrollHeight - pane.clientHeight);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    pane.scrollTop = target;
    return;
  }

  const initial = pane.scrollTop;
  let lastPosition = initial;
  let startedAt;
  const advance = time => {
    if (Math.abs(pane.scrollTop - lastPosition) > 1) return;
    startedAt ??= time;
    const progress = Math.min(1, (time - startedAt) / 220);
    pane.scrollTop = initial + (target - initial) * (1 - (1 - progress) ** 3);
    lastPosition = pane.scrollTop;
    if (progress < 1) frameRef.current = requestAnimationFrame(advance);
  };
  frameRef.current = requestAnimationFrame(advance);
}

// Reusable assistant bubble that renders Markdown safely.
// - Links open in new tab (target/rel set on <a>)
// - No raw HTML allowed (avoids XSS)
// - GFM enabled (lists, tables, autolink literals, etc.)
function AssistantBubble({ text, messageId, onSave, isSaved, isStreaming = false, streamingText = "", action, canSave = true }) {
  const displayText = isStreaming && streamingText ? streamingText : text;

  return (
    <div className="chat-system-font bg-gray-100 p-3 rounded-xl max-w-[70%] text-start whitespace-pre-wrap relative">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node, ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ht-cyan underline break-words"
            >
              {props.children || props.href}
            </a>
          ),
          // Make headings inline and not full-width
          h1: ({ node, ...props }) => (
            <p className="inline text-xl font-semibold mb-2 mt-1 leading-snug text-left break-words" {...props}>
              {props.children}
            </p>
          ),
          h2: ({ node, ...props }) => (
            <p className="inline text-lg font-semibold mb-2 mt-1 leading-snug text-left break-words" {...props}>
              {props.children}
            </p>
          ),
          h3: ({ node, ...props }) => (
            <h3 className="inline text-base font-semibold mb-2 mt-1 leading-snug text-left break-words" {...props}>
              {props.children}
            </h3>
          ),
          p: ({ node, ...props }) => (
            <p className="mb-2 last:mb-0 text-left break-words" {...props} />
          ),
          li: ({ node, ...props }) => <li className="mb-1 text-left break-words" {...props} />,
          code: ({ inline, className, children, ...props }) => (
            <code
              className={`${inline ? "px-1 py-0.5 rounded bg-gray-200" : ""} break-words`}
              {...props}
            >
              {children}
            </code>
          ),
        }}
      >
        {displayText || ""}
      </ReactMarkdown>
      {isStreaming && (
        <span className="inline-block w-2 h-4 bg-gray-600 ml-1 animate-pulse" />
      )}

      {!isStreaming && action}

      {/* Save button at bottom right */}
      {!isStreaming && canSave && <div className="flex items-center justify-end mt-3 pt-2 border-t border-gray-300">
        <button
          onClick={() => onSave(messageId)}
          title={isSaved ? "Saved response" : "Save response"}
          aria-label={isSaved ? "Saved response" : "Save response"}
          className={`p-1 rounded-md transition-opacity duration-200 ${isSaved ? "cursor-default" : "hover:opacity-80"
            } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300`}
          disabled={isSaved}
        >
          <HTGlyph name="bookmark" size={16} className={isSaved ? "text-ht-cyan" : undefined} />
        </button>
      </div>}
    </div>
  );
}

export default function AskAI() {
  const { user } = useAuth();
  const location = useLocation();
  const scope = getPropertyContextFromLocation(location)?.id || '';
  return <AskConversation key={`${user?.id || 'guest'}:${scope}`} />;
}

function AskConversation() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [propertyContext, setPropertyContext] = useState(() =>
    getPropertyContextFromLocation(location)
  );
  const [input, setInput] = useState(() => readQuestionHandoff(location.state, user?.id));
  const [messages, setMessages] = useState([]);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(null);
  const [paywallModal, setPaywallModal] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [savedNoteResponseKeys, setSavedNoteResponseKeys] = useState(() => new Set());
  const [isAnswering, setIsAnswering] = useState(false);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [isChatHistoryVisible, setIsChatHistoryVisible] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [streamingMessageId, setStreamingMessageId] = useState(null);
  const [searchWeb, setSearchWeb] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState(null);

  const toStableResponseKey = (value) => {
    if (value === null || value === undefined || value === "") return null;
    return String(value);
  };

  const normalizeForSavedKey = (value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  const buildIdKey = (value) => {
    const stable = toStableResponseKey(value);
    return stable ? `id:${stable}` : null;
  };

  const buildContentKey = (questionValue, answerValue) => {
    const question = normalizeForSavedKey(questionValue);
    const answer = normalizeForSavedKey(answerValue);
    if (!answer) return null;
    return `content:${question}||${answer}`;
  };

  const clearPropertyContext = () => {
    setPropertyContext(null);
    window.history.replaceState({}, document.title, location.pathname);
  };

  const getSavedNoteKeys = (note) => {
    const keys = [];
    const idCandidate =
      note?.chat_history_id ??
      note?.chatHistoryId ??
      note?.chat_history?.id ??
      note?.chatHistory?.id ??
      note?.message_id ??
      note?.messageId ??
      note?.ai_chat_history_id ??
      note?.aiChatHistoryId ??
      note?.source_message_id ??
      note?.sourceMessageId;
    const idKey = buildIdKey(idCandidate);
    if (idKey) keys.push(idKey);

    const savedQuestion =
      note?.question ??
      note?.user_message ??
      note?.userMessage ??
      note?.title ??
      "";
    const savedAnswer =
      note?.assistant_reply ??
      note?.assistantReply ??
      note?.answer ??
      note?.content ??
      note?.assistant_message ??
      note?.assistantMessage ??
      "";
    const contentKey = buildContentKey(savedQuestion, savedAnswer);
    if (contentKey) keys.push(contentKey);

    return keys;
  };

  const getQAPairKeys = (pair) => {
    const keys = [];
    const idKey = buildIdKey(pair?.answer?.chatHistoryId ?? pair?.answer?.id);
    if (idKey) keys.push(idKey);

    // `title` persisted by saveNote is truncated to 100 chars; mirror that for stable matching.
    const saveTitle = pair?.question?.content ? pair.question.content.slice(0, 100) : "";
    const answerContent = pair?.answer?.content ?? "";
    const contentKey = buildContentKey(saveTitle, answerContent);
    if (contentKey) keys.push(contentKey);

    return keys;
  };

  const isQAPairSaved = (pair) => {
    const keys = getQAPairKeys(pair);
    return keys.some((key) => savedNoteResponseKeys.has(key));
  };

  const hydrateSavedNoteResponseKeys = async () => {
    try {
      const notes = await getSavedNotes();
      const nextKeys = new Set();
      let idKeyCount = 0;
      let contentKeyCount = 0;
      notes.forEach((note) => {
        getSavedNoteKeys(note).forEach((key) => {
          if (key.startsWith("id:")) idKeyCount += 1;
          if (key.startsWith("content:")) contentKeyCount += 1;
          nextKeys.add(key);
        });
      });
      setSavedNoteResponseKeys(nextKeys);
      if (process.env.NODE_ENV === "development") {
        const sample = notes[0] || null;
        console.debug("AskAI saved-note hydration", {
          notesCount: notes.length,
          idKeyCount,
          contentKeyCount,
          sampleFields: sample
            ? {
              id: sample.id,
              chat_history_id: sample.chat_history_id,
              chatHistoryId: sample.chatHistoryId,
              title: sample.title,
              assistant_reply: sample.assistant_reply,
            }
            : null,
        });
      }
    } catch (err) {
      console.error("Error hydrating saved note response keys:", err);
    }
  };

  const refreshSavedNotesCount = async () => {
    try {
      const savedItemsResponse = await getAllSavedItems({ page: 1, limit: 100 });
      const combinedCount = getSavedItemsCountFromResponse(savedItemsResponse);
      if (typeof combinedCount === "number") {
        return combinedCount;
      }
    } catch (err) {
      console.error("Error refreshing saved items count:", err);
    }

    try {
      const notes = await getSavedNotes();
      const notesCount = Array.isArray(notes) ? notes.length : 0;
      return notesCount;
    } catch (err) {
      console.error("Error refreshing saved notes count:", err);
      return null;
    }
  };

  const openPaywallModal = ({ modalType, count, limit }) => {
    setSaveError(null);
    setPaywallModal({ modalType, count, limit });
  };


  const toggleSearchWeb = () => {
    setSearchWeb(prev => {
      const newValue = !prev;
      console.log("Search web toggled:", prev, "→", newValue);
      return newValue;
    });
    // Refocus input field after toggle to ensure it's ready for typing
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const toggleSaveQAPair = async (id) => {
    const pair = qaPairs.find((p) => p.id === id);
    if (!pair) return;
    const pairKeys = getQAPairKeys(pair);

    // Check if already saved
    if (pairKeys.some((key) => savedNoteResponseKeys.has(key))) {
      return; // Already saved, do nothing
    }

    // Resolve note entitlement/quota before any state changes
    const currentNotesCount = await refreshSavedNotesCount();
    if (typeof currentNotesCount !== "number") {
      setSaveError(
        "Couldn't verify your notes quota right now. Please try again in a moment."
      );
      setTimeout(() => setSaveError(null), 5000);
      return;
    }

    const noteGate = getSaveGateDecision({
      actionType: SAVE_ACTION_TYPES.NOTE,
      currentNotesCount,
      notesLimit: FREE_TIER_LIMITS.NOTES,
    });
    if (!noteGate.allowed) {
      openPaywallModal(noteGate);
      return;
    }

    // Use the actual chat history ID from the backend
    // Prefer chatHistoryId if stored, otherwise use the answer.id (which should be the chat_history_id)
    const actualMessageId = pair.answer.chatHistoryId || pair.answer.id;

    // Validate that we have a valid chat_history_id from the backend
    // Backend IDs should be numbers or strings, not temporary Date.now() values
    if (!actualMessageId) {
      console.error("❌ Missing chat_history_id:", pair);
      setSaveError("Cannot save note: Message ID not found. Please try again.");
      setTimeout(() => setSaveError(null), 5000);
      return;
    }

    // Check if it looks like a temporary ID (very large timestamp-like number)
    // Backend IDs are typically smaller integers or strings
    if (typeof actualMessageId === 'number' && actualMessageId > 1000000000000) {
      console.warn("⚠️ Possible temporary ID detected:", actualMessageId);
      // Still try to save - the backend will validate
    }

    // Optimistically update UI immediately for better UX
    setSavedNoteResponseKeys((prev) => {
      const next = new Set(prev);
      pairKeys.forEach((key) => next.add(key));
      return next;
    });

    try {
      setPaywallModal(null);
      await saveNote({
        chat_history_id: actualMessageId,
        title: pair.question.content.slice(0, 100),
      });

      // Refresh the actual saved notes count from the backend
      await refreshSavedNotesCount();
      // Keep local mapping aligned with backend source of truth
      hydrateSavedNoteResponseKeys();

      // Show success feedback
      setSaveSuccess("Note saved successfully!");
      setTimeout(() => setSaveSuccess(null), 2000);
    } catch (err) {
      console.error("❌ Error saving note:", err);
      console.error("❌ Error response:", err?.response?.data);
      console.error("❌ Error message:", err?.response?.data?.message);

      // Revert optimistic update on error
      setSavedNoteResponseKeys((prev) => {
        const next = new Set(prev);
        pairKeys.forEach((key) => next.delete(key));
        return next;
      });

      const backendMessage = err?.response?.data?.message || "";
      if (isLimitErrorMessage(backendMessage)) {
        const latestCount = await refreshSavedNotesCount();
        openPaywallModal({
          modalType: PAYWALL_MODAL_TYPES.NOTES,
          count:
            typeof latestCount === "number" ? latestCount : currentNotesCount,
          limit: FREE_TIER_LIMITS.NOTES,
        });
        return;
      }

      setSaveError(
        backendMessage ||
        "Failed to save note. You may have reached the limit."
      );
      setTimeout(() => setSaveError(null), 5000);
    }
  };

  const qaPairs = useMemo(() => {
    const pairs = [];
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const next = messages[i + 1];
      if (msg?.role === "user" && next?.role === "assistant") {
        pairs.push({
          id: `qa-${msg.id}-${next.id}`, // unique ID with both message IDs
          question: msg,
          answer: next,
        });
        i++;
      }
    }
    return pairs;
  }, [messages]);

  const conversationRef = useRef(null);
  const conversationContentRef = useRef(null);
  const latestAnswerRef = useRef(null);
  const placeAnswerRef = useRef(null);
  const scrollFrameRef = useRef(0);
  const inputRef = useRef(null);
  const streamingIntervalRef = useRef(null);
  const activeAnswerRef = useRef(null);
  const historyRequestRef = useRef(0);
  const [canJumpToLatest, setCanJumpToLatest] = useState(false);
  const [jumpHasFocus, setJumpHasFocus] = useState(false);
  const hasMessages = messages.length > 0;
  const restoredSessionRef = useRef(null);

  // const questionLimit = 5; // Commented out - removed 5 question limit per session
  // const questionLimit = Infinity; // Not needed anymore - limit removed
  const currentSession = sessions.find((s) => s.id === currentSessionId);
  const currentQuestionCount = currentSession?.questions.length || 0;
  // const questionLimitReached = currentQuestionCount >= questionLimit; // Commented out - removed message limitation
  const questionLimitReached = false; // Always allow questions - removed message limitation

  const suggestions = [
    "What is leasehold?",
    "How much stamp duty will I pay?",
    "What's a good mortgage deposit?",
    "Explain property chain risks",
    "What are conveyancing fees?",
  ];

  useEffect(() => {
    const nextPropertyContext = getPropertyContextFromLocation(location);
    if (nextPropertyContext) {
      setPropertyContext(nextPropertyContext);
    } else if (!location.search && !location.state?.propertyId) {
      setPropertyContext(null);
    }
  }, [location]);

  useEffect(() => {
    // Refresh saved notes count on component mount
    refreshSavedNotesCount();
    // Hydrate saved icon state from persisted notes
    hydrateSavedNoteResponseKeys();

    // Remove the historical unscoped handoff without reading another account’s text.
    localStorage.removeItem("dashboard_query");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        setIsLoadingSessions(true);
        const response = await getAIChatConversations();
        const data = response?.conversations || [];
        const mapped = data.map((conv) => ({
          id: conv.conversation_id?.toString() || Date.now().toString(),
          title: conv.preview || "New Chat",
          preview: conv.preview,
          createdAt: new Date(conv.lastMessageAt),
          questions: Array(conv.messageCount).fill(null),
          remaining: conv.remainingQuestions,
          saved: conv.is_saved,
          messages: conv.messages || [],
        }));
        // Preserve restored guest session if it was added before fetch completed
        const restored = restoredSessionRef.current;
        if (restored && !mapped.some((s) => s.id === restored.id)) {
          setSessions([restored, ...mapped]);
        } else {
          setSessions(mapped);
        }
      } catch (err) {
        console.error("Could not load sessions", err);
      } finally {
        setIsLoadingSessions(false);
      }
    };

    fetchSessions();
  }, []);

  // Restore guest conversation when arriving from login/register (or any navigation from landing with chat)
  const GUEST_CHAT_MESSAGES_TO_RESTORE = "guest_chat_messages_to_restore";

  useEffect(() => {
    const restored = new URLSearchParams(location.search).get("conversation");
    const id =
      location.state?.conversationId ||
      (localManualAskEnabled || /^guest_[0-9a-f-]{36}$/i.test(restored || "") ? restored : null) ||
      null;
    const claimId = id && String(id).trim() !== "" ? id : null;

    // Authenticated history is the source of truth; unscoped tab text cannot
    // establish ownership or turn a failed claim into a private conversation.
    try { sessionStorage.removeItem(GUEST_CHAT_MESSAGES_TO_RESTORE); } catch {}
    if (claimId) {
      setCurrentSessionId(String(claimId));
      loadConversationHistory(String(claimId));
    }

    window.history.replaceState(
      {},
      document.title,
      `${location.pathname}${location.search || ""}`
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const updateJumpToLatest = useCallback(() => {
    const pane = conversationRef.current;
    setCanJumpToLatest(Boolean(pane && pane.scrollHeight - pane.scrollTop - pane.clientHeight > 4));
  }, []);

  useEffect(() => {
    updateJumpToLatest();
    const pane = conversationRef.current;
    const content = conversationContentRef.current;
    if (!pane || !content) return;

    const observer = new ResizeObserver(updateJumpToLatest);
    observer.observe(pane);
    observer.observe(content);
    return () => observer.disconnect();
  }, [hasMessages, isLoadingHistory, updateJumpToLatest]);

  useLayoutEffect(() => {
    const placement = placeAnswerRef.current;
    const pane = conversationRef.current;
    const answer = latestAnswerRef.current;
    if (!placement || !pane || !answer) return;
    placeAnswerRef.current = null;

    if (placement.restoreInputFocus) inputRef.current?.focus({ preventScroll: true });
    const visibleBottom = pane.getBoundingClientRect().top + pane.clientTop + pane.clientHeight;
    const openingHeight = Math.min(84, pane.clientHeight / 2);
    const adjustment = answer.getBoundingClientRect().top + openingHeight - visibleBottom;
    if (adjustment > 1) {
      moveConversation(pane, pane.scrollTop + adjustment, scrollFrameRef);
    }
  }, [messages]);

  const stopConversationMotion = useCallback(() => cancelAnimationFrame(scrollFrameRef.current), []);

  const jumpToLatest = () => {
    const pane = conversationRef.current;
    if (!pane) return;
    inputRef.current?.focus({ preventScroll: true });
    moveConversation(pane, pane.scrollHeight, scrollFrameRef);
  };

  // Cleanup streaming interval on unmount
  useEffect(() => {
    return () => {
      activeAnswerRef.current = null;
      historyRequestRef.current += 1;
      stopConversationMotion();
      if (streamingIntervalRef.current) {
        clearInterval(streamingIntervalRef.current);
        streamingIntervalRef.current = null;
      }
    };
  }, [stopConversationMotion]);

  const loadConversationHistory = async (sessionId, options = {}) => {
    const { silent = false } = options;
    const request = ++historyRequestRef.current;
    if (!silent) setIsLoadingHistory(true);
    try {
      const msgs = await getAIChatHistory(sessionId);
      if (request !== historyRequestRef.current) return null;
      const questions = msgs.filter((m) => m.role === "user").map((m) => m.content);
      setSessions((prev) => {
        const existing = prev.find((s) => s.id === sessionId);
        if (existing) {
          return prev.map((s) =>
            s.id === sessionId ? { ...s, messages: msgs, questions } : s
          );
        }
        // Claimed guest session: add to list so sidebar shows it even before fetchSessions completes
        return [
          {
            id: sessionId,
            title: questions[0] ? questions[0].substring(0, 50) + (questions[0].length > 50 ? "..." : "") : "Previous chat",
            preview: questions[0] || "New Chat",
            createdAt: new Date(),
            questions,
            remaining: 0,
            saved: false,
            messages: msgs,
          },
          ...prev,
        ];
      });
      setMessages(msgs);
      return msgs;
    } catch (err) {
      if (request !== historyRequestRef.current) return null;
      console.error(err);
      setMessages([]);
      return [];
    } finally {
      if (request === historyRequestRef.current) setIsLoadingHistory(false);
    }
  };

  // Function to simulate typing effect
  const streamText = (fullText, messageId, onComplete) => {
    // Clear any existing interval
    if (streamingIntervalRef.current) {
      clearInterval(streamingIntervalRef.current);
    }

    setStreamingMessageId(messageId);
    setStreamingText("");

    let currentIndex = 0;
    const words = fullText.split(" ");

    const streamInterval = setInterval(() => {
      if (currentIndex < words.length) {
        const currentText = words.slice(0, currentIndex + 1).join(" ");
        setStreamingText(currentText);
        currentIndex++;
      } else {
        clearInterval(streamInterval);
        streamingIntervalRef.current = null;
        onComplete();
      }
    }, 30); // Adjust speed: lower = faster, higher = slower (30ms per word)

    streamingIntervalRef.current = streamInterval;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!input.trim() || questionLimitReached || activeAnswerRef.current !== null) return;
    stopConversationMotion();
    const questionId = Date.now();
    activeAnswerRef.current = questionId;
    setIsAnswering(true);

    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const tempUserMsg = {
      id: questionId,
      uiId: questionId,
      role: "user",
      content: input,
      time,
    };

    const loadingMsg = {
      id: questionId + 1,
      role: "assistant",
      content: "__typing__",
      time,
    };

    placeAnswerRef.current = {
      restoreInputFocus: !messages.length && inputRef.current?.parentElement?.contains(document.activeElement),
    };
    setMessages((prev) => [...prev, tempUserMsg, loadingMsg]);
    setInput("");

    try {
      const manualScope = {
        ...manualScopeForRequest(user?.id, currentSessionId, messages, propertyContext?.id),
        itemSelection: "context",
      };
      const result = await askAIChat(
        input,
        currentSessionId,
        searchWeb,
        false,
        propertyContext?.id || null,
        localManualAskEnabled ? manualScope : null
      );
      if (activeAnswerRef.current !== questionId) return;

      if (result.concernAccount?.propertyId) {
        const id = result.concernAccount.propertyId;
        setPropertyContext(current => current?.id === id ? current : { id, label: `Property ${id}` });
      }
      const latestHistory = result.chatHistory?.[result.chatHistory.length - 1];
      // Use the chat_history_id from backend - this is the ID we need for saving
      const chatHistoryId = latestHistory?.id || null;
      const userMessageId = chatHistoryId || Date.now();
      // Assistant message uses the same chat_history_id as they're part of the same record
      const assistantMessageId = chatHistoryId || Date.now() + 1;

      const userMsg = {
        id: userMessageId,
        uiId: tempUserMsg.id,
        role: "user",
        content: latestHistory?.userMessage || input,
        time,
        chatHistoryId: chatHistoryId, // Store the backend chat_history_id
      };

      const fullResponse = latestHistory?.assistantReply || result.reply || "";

      const actions = result.actions || latestHistory?.actions;
      if (localManualAskEnabled && chatHistoryId && isManualAction(actions)) {
        rememberManualContext(user?.id, manualScope, chatHistoryId);
        const params = new URLSearchParams(location.search);
        if (result.conversation_id && params.get("conversation") !== String(result.conversation_id)) {
          params.set("conversation", result.conversation_id);
          navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
        }
      }
      const assistantMsg = {
        id: assistantMessageId,
        role: "assistant",
        content: fullResponse,
        actions,
        manualScope,
        homeContext: result.homeContext,
        concernResult: result.concernAccount ? result : null,
        surveyResult: result.surveyResult,
        surveyOwnerId: user?.id,
        time,
        chatHistoryId: chatHistoryId, // Store the backend chat_history_id for saving
      };

      if (!currentSessionId) {
        const newSessionId = result.conversation_id?.toString();
        const newSession = {
          id: newSessionId,
          title: input,
          preview: input,
          createdAt: new Date(),
          questions: [input],
          remaining: result.remainingQuestions ?? Infinity, // Unlimited questions
          saved: false,
          messages: [userMsg, assistantMsg],
        };
        setSessions((prev) => [newSession, ...prev]);
        setCurrentSessionId(newSessionId);
      } else {
        // Existing session
        setSessions((prev) =>
          prev.map((s) =>
            s.id === currentSessionId
              ? {
                ...s,
                questions: [...s.questions, input],
                remaining: result.remainingQuestions ?? Infinity, // Unlimited questions
                preview: s.preview || input,
                messages: [...s.messages, userMsg, assistantMsg],
              }
              : s
          )
        );
      }

      // Replace loading message with actual user message and add streaming assistant message
      const streamingAssistantMsg = {
        ...assistantMsg,
        content: "", // Start with empty content, will be filled by streaming
      };

      setMessages((prev) => prev.map(message => {
        if (message === tempUserMsg) return userMsg;
        if (message === loadingMsg) return streamingAssistantMsg;
        return message;
      }));

      const finishAnswer = () => {
        setMessages((prev) =>
          prev.map((m) =>
            m === streamingAssistantMsg
              ? { ...m, content: fullResponse }
              : m
          )
        );
        setStreamingMessageId(null);
        setStreamingText("");
        setIsAnswering(false);
        activeAnswerRef.current = null;
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) finishAnswer();
      else streamText(fullResponse, assistantMessageId, finishAnswer);

      if (!currentSessionId && result.conversation_id) {
        setCurrentSessionId(result.conversation_id.toString());
      }
    } catch (err) {
      if (activeAnswerRef.current !== questionId) return;
      console.error("Chat error", err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingMsg.id
            ? { ...m, content: "Something went wrong. Please try again." }
            : m
        )
      );
      setIsAnswering(false);
      activeAnswerRef.current = null;
    }
  };


  const handleSaveSession = async (sessionId = null) => {
    // If sessionId is provided, use it; otherwise use currentSessionId
    const targetSessionId = sessionId !== null ? sessionId : currentSessionId;
    const savedSessionsCount = sessions.filter((s) => s.saved).length;
    const isCurrentDisplayedSession = targetSessionId === currentSessionId;

    const sessionGate = getSaveGateDecision({
      actionType: SAVE_ACTION_TYPES.SESSION,
      usedSessions: savedSessionsCount,
      sessionLimit: FREE_TIER_LIMITS.SESSION,
    });
    if (!sessionGate.allowed) {
      openPaywallModal(sessionGate);
      return;
    }


    if (!targetSessionId) {
      console.error("❌ No session ID to save");
      setSaveError("No session to save. Please start a conversation first.");
      return;
    }

    // Check if target session has any content
    const targetSession = sessions.find((s) => s.id === targetSessionId);
    const displayedConversationHasContent =
      qaPairs.length > 0 || messages.some((m) => m?.role === "user");
    const targetSessionHasContent =
      !!targetSession &&
      ((Array.isArray(targetSession.questions) &&
        targetSession.questions.length > 0) ||
        (Array.isArray(targetSession.messages) &&
          targetSession.messages.some((m) => m?.role === "user")));
    const hasContentToSave = isCurrentDisplayedSession
      ? displayedConversationHasContent
      : targetSessionHasContent;
    if (!hasContentToSave) {
      console.error("❌ No content to save in target session");
      setSaveError("No conversation to save. Please ask a question first.");
      return;
    }

    try {
      setPaywallModal(null);
      await saveAIChatConversation(targetSessionId, true);

      // Update local state
      setSessions((prev) =>
        prev.map((s) => (s.id === targetSessionId ? { ...s, saved: true } : s))
      );

      // Show success message
      setSaveSuccess("Session saved successfully!");
      setSaveError(null);

      // Clear success message after 3 seconds
      setTimeout(() => setSaveSuccess(null), 3000);
    } catch (err) {
      console.error("❌ Error saving session:", err);
      console.error("Error details:", err.response?.data);

      const backendMessage = err?.response?.data?.message || "";
      if (isLimitErrorMessage(backendMessage)) {
        openPaywallModal({
          modalType: PAYWALL_MODAL_TYPES.SESSION,
          count: Math.max(savedSessionsCount, FREE_TIER_LIMITS.SESSION),
          limit: FREE_TIER_LIMITS.SESSION,
        });
        return;
      }

      // Show user-friendly error message
      setSaveError(backendMessage || "Failed to save session. Please try again.");
      setSaveSuccess(null);
    }
  };

  const handleSaveCurrentSession = () => {
    handleSaveSession(currentSessionId);
  };

  const handleDeleteSession = (sessionId, e) => {
    e?.stopPropagation(); // Prevent session selection when clicking delete

    // Check if session is saved
    const session = sessions.find((s) => s.id === sessionId);
    if (session?.saved) {
      setSaveError("Saved sessions cannot be deleted. Please unsave the session first.");
      setTimeout(() => setSaveError(null), 5000);
      return;
    }

    setSessionToDelete(sessionId);
  };

  const confirmDeleteSession = async () => {
    if (!sessionToDelete) return;

    // Double-check if session is saved before deletion
    const session = sessions.find((s) => s.id === sessionToDelete);
    if (session?.saved) {
      setSessionToDelete(null);
      setSaveError("Saved sessions cannot be deleted. Please unsave the session first.");
      setTimeout(() => setSaveError(null), 5000);
      return;
    }

    try {
      const response = await deleteAIChatConversation(sessionToDelete);

      // Check if backend returned an error message even with 200 status
      if (response?.message && response.message.toLowerCase().includes("not deleted")) {
        setSessionToDelete(null);
        setSaveError(response.message || "Cannot delete this session. It may be saved.");
        setTimeout(() => setSaveError(null), 5000);
        return;
      }

      // Remove session from state
      setSessions((prev) => prev.filter((s) => s.id !== sessionToDelete));

      // If the deleted session was the current one, clear it
      if (sessionToDelete === currentSessionId) {
        resetAnswerDelivery();
        setMessages([]);
        setInput("");
        setCurrentSessionId(null);
        clearPropertyContext();
      }

      // Close confirmation modal
      setSessionToDelete(null);

      // Show success message
      setSaveSuccess("Session deleted successfully!");
      setTimeout(() => setSaveSuccess(null), 2000);
    } catch (err) {
      console.error("Error deleting session:", err);
      setSessionToDelete(null);
      const errorMessage = err?.response?.data?.message || err?.response?.data?.error || "Failed to delete session. Please try again.";
      setSaveError(errorMessage);
      setTimeout(() => setSaveError(null), 5000);
    }
  };

  const cancelDeleteSession = () => {
    setSessionToDelete(null);
  };

  const resetAnswerDelivery = () => {
    stopConversationMotion();
    historyRequestRef.current += 1;
    setIsLoadingHistory(false);
    activeAnswerRef.current = null;
    placeAnswerRef.current = null;
    setIsAnswering(false);
    setStreamingText("");
    setStreamingMessageId(null);
    // Clear any active streaming intervals
    if (streamingIntervalRef.current) {
      clearInterval(streamingIntervalRef.current);
      streamingIntervalRef.current = null;
    }
  };

  const handleNewSession = (options = {}) => {
    resetAnswerDelivery();
    setMessages([]);
    if (!options.preserveInput) setInput("");
    rememberManualContext(user?.id, null);
    setSaveError(null);
    setSaveSuccess(null);
    setCurrentSessionId(null);
    clearPropertyContext();
    // Preserve persisted saved note state across sessions
    // Focus input field for new session
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const handleSessionSelect = (sessionId) => {
    if (sessionId === currentSessionId) return;
    resetAnswerDelivery();
    setCurrentSessionId(sessionId);
    clearPropertyContext();
    loadConversationHistory(sessionId);
  };

  const formatTimeAgo = (ts) => {
    const now = Date.now();
    const past = new Date(ts).getTime();
    const diffMs = now - past;

    const mins = Math.floor(diffMs / 60000);
    const hours = Math.floor(diffMs / (60000 * 60));
    const days = Math.floor(diffMs / (60000 * 60 * 24));
    const weeks = Math.floor(diffMs / (60000 * 60 * 24 * 7));
    const months = Math.floor(diffMs / (60000 * 60 * 24 * 30));
    const years = Math.floor(diffMs / (60000 * 60 * 24 * 365));

    if (years > 0) return `${years}y ago`;
    if (months > 0) return `${months}mo ago`;
    if (weeks > 0) return `${weeks}w ago`;
    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (mins > 0) return `${mins}m ago`;
    return "now";
  };

  const firstQuestion = currentSession?.questions?.[0];
  const sessionTitle = useMemo(() => {
    if (!currentSessionId || !currentSession) return "New Chat Session";
    // const remaining = questionLimit - currentQuestionCount; // Commented out - removed limit display
    return firstQuestion
      ? `${firstQuestion}` // Removed remaining questions count
      : "New Chat Session";
  }, [currentSessionId, currentSession, firstQuestion]);

  return (
    <div className="chat-system-font flex h-full">
      {/* Sidebar */}
      {isChatHistoryVisible && (
        <aside className="w-[356px] flex flex-col bg-white">
          <div className="flex-shrink-0 px-4 py-3 text-xs text-gray-500 flex items-center justify-between">
            <div className="flex flex-col space-y-1">
              <div className="flex items-center space-x-2">
                <HTGlyph name="clock" size={16} className="text-gray-400 " />
                <span>Chat history will be deleted after 7 days.</span>
              </div>
              <span
                title="Pro tier launching soon."
                className="inline-block  text-gray-600  py-1 rounded-md text-xs font-medium opacity-50 cursor-not-allowed ml-6"
              >
                Upgrade to pro
              </span>
            </div>
            <button
              onClick={() => setIsChatHistoryVisible(!isChatHistoryVisible)}
              className="text-gray-400 hover:text-gray-600 transition-colors"
              title={isChatHistoryVisible ? "Hide sidebar" : "Show sidebar"}
            >
              <HTGlyph name="collapse" size={20} />
            </button>
          </div>

          <div className="flex-shrink-0 px-4 pb-2">
            <div className="relative">
              <HTGlyph name="search" size={16} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 " />
              <input
                type="text"
                placeholder="Search Chats"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-sm pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring focus:border-ht-cyan"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 space-y-2 scroll-smooth ">
            {isLoadingSessions ? (
              <div className="flex flex-col items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-ht-cyan mb-2"></div>
                <p className="text-gray-500 text-sm">Loading sessions...</p>
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-gray-400 text-sm">No chat sessions found</p>
            ) : (
              sessions
                .filter((s) => {
                  if (!searchTerm.trim()) return true;
                  const lower = searchTerm.toLowerCase();
                  return (
                    s.preview?.toLowerCase().includes(lower) ||
                    s.questions.some((q) => q?.toLowerCase().includes(lower))
                  );
                })
                .map((s) => (
                  <div
                    key={s.id}
                    className={`group relative rounded-lg p-4 cursor-pointer transition-colors ${s.id === currentSessionId
                      ? "bg-sky-50"
                      : "bg-white hover:bg-sky-50"
                      }`}
                    onClick={() => handleSessionSelect(s.id)}
                  >
                    {/* Saved indicator and Delete button */}
                    <div className="absolute top-2 right-2 flex items-center gap-2">
                      {s.saved && (
                        <div className="flex items-center space-x-1 text-xs text-gray-500">
                          <span className="text-gray-500">Saved</span>
                          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        </div>
                      )}
                      {!s.saved && (
                        <button
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-md hover:bg-red-100 text-red-500 hover:text-red-700"
                          onClick={(e) => handleDeleteSession(s.id, e)}
                          title="Delete session"
                        >
                          <HTGlyph name="delete" size={16} />
                        </button>
                      )}
                    </div>
                    <div className="space-y-0.5 pr-8">
                      <div className="text-sm font-medium text-gray-900 leading-tight">
                        {s.preview || s.title || "New Chat"}
                      </div>
                      <div className="flex items-center text-xs text-gray-500 leading-tight">
                        <span>{formatTimeAgo(s.createdAt)}</span>
                        <span className="mx-1">·</span>
                        <span>{s.questions.length}</span>
                      </div>
                      {!s.saved && s.questions.length > 0 && (
                        <button
                          className="text-xs text-ht-cyan hover:underline leading-tight"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSaveSession(s.id);
                          }}
                        >
                          Save Session
                        </button>
                      )}
                    </div>
                  </div>
                ))
            )}
          </div>

          <div className="flex-shrink-0 px-4 py-3 text-xs text-gray-400 space-y-1">

            <p>{sessions.length} total sessions</p>

            <p
              className={
                sessions.filter((s) => s.saved).length >= 3
                  ? "text-red-600"
                  : "text-gray-400"
              }
            >
              {sessions.filter((s) => s.saved).length}/3 sessions saved
            </p>

            <p>
              {sessions.reduce((total, s) => total + s.questions.length, 0)} total
              questions asked
            </p>

            {sessions.filter((s) => s.saved).length >= 3 && (
              <p className="text-red-600 mt-1">
                save limit reached.{" "}
                <span
                  title="Pro tier launching soon."
                  className="text-gray-400 cursor-not-allowed line-through"
                >
                  upgrade to pro
                </span>{" "}
                to save unlimited sessions.
              </p>
            )}
          </div>
        </aside>
      )}


      <main className="flex-1 flex flex-col px-4 py-4 overflow-hidden sm:px-8">
        {String(currentSessionId).startsWith("guest_") && <SourceReview key={currentSessionId} context={{area:"exchange",conversation:currentSessionId}}/>}
        <div className="flex flex-col gap-3 mb-6 shrink-0 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-3 flex-1 sm:flex-row sm:items-center sm:gap-4">
            {!isChatHistoryVisible && (
              <button
                onClick={() => setIsChatHistoryVisible(true)}
                className="w-fit rounded-lg p-2 transition-all flex items-center justify-center"
                title="Show sidebar"
              >
                <HTGlyph name="expand" size={20} />
              </button>
            )}
            <GuestClaimRecovery userId={user?.id} onClaim={id => {
              setCurrentSessionId(String(id));
              loadConversationHistory(String(id));
            }} />
            <PageTitle>Ask HomeTruth</PageTitle>
            <div className="flex flex-wrap gap-2">
              <div className="bg-gray-100 text-gray-600 text-sm rounded-lg px-3 py-1">
                {sessions.length} total sessions
              </div>
              <div
                className={`text-sm rounded-lg px-3 py-1 ${sessions.filter((s) => s.saved).length >= 3
                  ? "bg-red-100 text-red-600"
                  : "bg-sky-50 text-ht-cyan"
                  }`}
              >
                {sessions.filter((s) => s.saved).length}/3 Saved
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:justify-end">

            <button
              onClick={handleNewSession}
              className="bg-ht-cyan hover:bg-ht-cyan-light text-white px-4 py-2 rounded-lg text-sm"
            >
              New session
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow p-6 flex flex-col overflow-hidden mt-4">
          {isLoadingHistory ? (
            <div className="flex items-center justify-center flex-1">
              <div className="text-gray-500">
                Loading conversation history...
              </div>
            </div>
          ) : messages.length === 0 ? (
            <>
              {/* Empty state */}
              <div className="w-full mb-4">
                {/* Header with dynamic title */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex-1">
                    <h2 className="text-lg font-semibold text-gray-900">
                      {sessionTitle}
                    </h2>
                  </div>

                  {currentSessionId &&
                    !currentSession?.saved &&
                    currentQuestionCount > 0 && (
                      <button
                        onClick={handleSaveCurrentSession}
                        className="text-sm text-ht-cyan hover:text-ht-cyan-light font-medium"
                      >
                        Save Session
                      </button>
                    )}
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-3 flex flex-col gap-3 shadow-sm">
                  <PropertyContextNotice
                    context={propertyContext}
                    onClear={() => handleNewSession({ preserveInput: true })}
                  />
                  <div className="relative w-full">
                    <input
                      ref={inputRef}
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          handleSubmit(); // or whatever function you're using
                        }
                      }}
                      placeholder="Ask a property question..."
                      disabled={questionLimitReached}
                      className="w-full text-base bg-white h-14 pl-4 pr-12 focus:outline-none disabled:cursor-not-allowed"
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSubmit();
                      }}
                      disabled={questionLimitReached}
                      aria-label="Send question"
                      className={`absolute top-1/2 right-3 -translate-y-1/2 h-8 w-8 rounded-full text-white flex items-center justify-center ${questionLimitReached
                        ? "bg-gray-300 cursor-not-allowed"
                        : "bg-ht-cyan"
                        }`}
                    >
                      <HTGlyph name="send" size={16} />
                    </button>
                  </div>

                  <div className="border-t border-gray-200" />

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSearchWeb();
                      }}
                      className={`relative flex items-center justify-between text-sm px-4 py-2 rounded-lg transition-all duration-200 cursor-pointer select-none border-2 min-w-[140px] ${searchWeb
                        ? "bg-ht-cyan border-ht-cyan text-white hover:bg-ht-cyan-light hover:border-ht-cyan-light shadow-md"
                        : "bg-white border-gray-300 text-gray-700 hover:border-gray-400 hover:bg-gray-50"
                        }`}
                      style={{ WebkitTapHighlightColor: 'transparent' }}
                    >
                      <div className="flex items-center gap-2">
                        <HTGlyph name="globe" size={16} />
                        <span className="font-medium">Search the web</span>
                      </div>
                      <div className={`flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full text-xs font-bold transition-all ${searchWeb
                        ? "bg-white/30 text-white"
                        : "bg-gray-200 text-gray-600"
                        }`}>
                        {searchWeb ? "ON" : "OFF"}
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-r from-sky-50 to-gray-50 border border-sky-100 rounded-xl p-4 mb-4 shrink-0">
                <div className="flex items-center gap-2">
                  <HTGlyph name="suggestion" size={20} className="text-ht-cyan flex-shrink-0" />
                  <p className="text-sm font-medium text-ht-dark">
                    You've got 3 months of unlimited questions, explore freely while it's active!
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mb-6 shrink-0">
                {suggestions.map((text, i) => (
                  <button
                    key={i}
                    onClick={() => setInput(text)}
                    className="bg-gray-100 text-gray-800 text-sm px-4 py-2 rounded-full hover:bg-gray-200 transition"
                  >
                    {text}
                  </button>
                ))}
              </div>

              {/* <div className="bg-sky-50 border border-sky-100 text-ht-cyan text-sm p-4 rounded-lg shrink-0">
                <div className="flex items-center space-x-2">
                  <HTGlyph name="info" size={20} />{" "}
                  <p className="font-medium text-gray-600">Welcome to Ask HomeTruth!</p>
                </div>

                <p className="text-gray-600 ml-8 text-xs mt-2">
                  You can create unlimited sessions with unlimited questions. Save
                  up to 3 important sessions to prevent them from being deleted
                  after 7 days.
                </p>
                <p className="ml-8 text-ht-cyan mt-2 text-xs">
                  Try asking one of the suggested questions above, or type your
                  own property-related question.
                </p>
              </div> */}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4 shrink-0 ">
                <div className="flex-1">
                  <h2 className="text-lg font-semibold text-gray-900">
                    <span className="text-black">
                      {currentSession?.questions?.[0] || "New Chat Session"}
                    </span>
                    {/* Removed remaining questions count display */}
                  </h2>
                </div>

                {currentSessionId &&
                  !currentSession?.saved &&
                  currentQuestionCount > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveCurrentSession();
                      }}
                      className="text-xs text-ht-cyan hover:underline leading-tight"
                    >
                      Save Session
                    </button>
                  )}
              </div>

              <div ref={conversationRef} aria-label="Conversation" role="region" tabIndex={0}
                className="bg-white rounded-3xl p-4 mb-4 overflow-y-auto max-h-[580px] [overflow-anchor:none]"
                onScroll={updateJumpToLatest} onWheelCapture={stopConversationMotion}
                onTouchStartCapture={stopConversationMotion} onPointerDownCapture={stopConversationMotion}
                onKeyDownCapture={event => {
                  if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) stopConversationMotion();
                }}>
                <div ref={conversationContentRef}>
                  {qaPairs.map((pair, index) => (
                    <div key={pair.question.uiId ?? pair.id} className="mb-6 relative">
                      <div className="flex justify-end">
                        <div className="bg-ht-cyan p-3 rounded-xl max-w-[70%] whitespace-pre-wrap text-white">
                          {pair.question.content}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <div className="text-xs text-gray-400 mt-1">
                          {pair.question.time}
                        </div>
                      </div>

                      <div ref={index === qaPairs.length - 1 ? latestAnswerRef : undefined}
                        className={`flex justify-start mt-2 items-start space-x-2 ${pair.question.uiId || pair.answer.content === "__typing__" ? "min-h-[84px]" : ""}`}>
                        {pair.answer.content === "__typing__" || (streamingMessageId === pair.answer.id && !streamingText) ? (
                          <div className="bg-gray-100 p-3 rounded-xl max-w-[70%] whitespace-pre-wrap">
                            <span role="status" className="text-gray-600">Answering…</span>
                          </div>
                        ) : (
                          <AssistantBubble
                            text={pair.answer.content}
                            canSave={!pair.answer.concernResult && !concernAction(pair.answer.actions)}
                            messageId={pair.answer.id}
                            onSave={() => toggleSaveQAPair(pair.id)}
                            isSaved={isQAPairSaved(pair)}
                            action={concernAction(pair.answer.actions) || pair.answer.concernResult ? <ConcernAskAction userId={user?.id} messageId={pair.answer.chatHistoryId} conversationId={currentSessionId}
                              action={concernAction(pair.answer.actions)} question={pair.question.content} initialResult={pair.answer.concernResult}
                              onResolved={result => {
                                if (result.concernAccount?.propertyId) {
                                  const id = result.concernAccount.propertyId;
                                  setPropertyContext(current => current?.id === id ? current : { id, label: `Property ${id}` });
                                }
                                const latest = result.chatHistory?.[result.chatHistory.length - 1];
                                setMessages(current => current.map(message => message.role === 'assistant' && message.id === pair.answer.id ? { ...message, content: latest?.assistantReply || result.reply || '', concernResult: result, actions: result.actions || latest?.actions || [] } : message));
                              }} /> : handoverAction(pair.answer.actions) ? <HandoverAskAction action={handoverAction(pair.answer.actions)} fallbackPropertyId={propertyContext?.id} /> : homeAction(pair.answer.actions) ? <HomeAskAction key={`${user?.id}:${pair.answer.id}`} question={pair.question.content} messageId={pair.answer.chatHistoryId} conversationId={currentSessionId} initialResult={pair.answer.homeContext} onResolved={(result, home) => {
                              if (result.propertyId) setPropertyContext({id: result.propertyId, label: home?.label || `Property ${result.propertyId}`});
                              const latest = result.chatHistory?.[result.chatHistory.length - 1];
                              setMessages(current => current.map(message => message.role === 'assistant' && message.id === pair.answer.id ? { ...message, content: latest?.assistantReply || result.reply || '', actions: result.actions || latest?.actions || [], homeContext: null, concernResult: result.concernAccount ? result : null, surveyResult: result.surveyResult, surveyOwnerId: user?.id } : message));
                            }} /> : surveyAction(pair.answer.actions) ? <SurveyAskAction key={`${user?.id}:${pair.answer.id}`} userId={user?.id} messageId={pair.answer.chatHistoryId} action={surveyAction(pair.answer.actions)} fallbackPropertyId={propertyContext?.id} question={pair.question.content} initialResult={pair.answer.surveyOwnerId === user?.id ? pair.answer.surveyResult : null} /> : localManualAskEnabled && isManualAction(pair.answer.actions) &&
                              <ManualAskAction key={pair.answer.id} userId={user?.id} messageId={pair.answer.chatHistoryId} question={pair.question.content}
                                scope={manualScopeFor(pair.answer.actions, readManualContext(user?.id, pair.answer.chatHistoryId) ?? pair.answer.manualScope)} />}
                            isStreaming={streamingMessageId === pair.answer.id}
                            streamingText={streamingMessageId === pair.answer.id ? streamingText : ""}
                          />
                        )}

                      </div>

                      <div className="text-xs text-gray-400 mt-1 ml-1">
                        {pair.question.time}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="shrink-0 relative">
                {(canJumpToLatest || jumpHasFocus) && (
                  <div className="ht-ui absolute right-2 bottom-full z-10 mb-1">
                    <button type="button" className="ht-button" data-variant="secondary"
                      onFocus={() => setJumpHasFocus(true)} onBlur={() => setJumpHasFocus(false)} onClick={jumpToLatest}>
                      <HTIcon name="arrow-down" assetBase={process.env.PUBLIC_URL + "/assets/brand/"} /> Jump to latest
                    </button>
                  </div>
                )}
                <div className="rounded-3xl border border-gray-200 bg-white p-3 flex flex-col gap-3 shadow-sm">
                  <PropertyContextNotice
                    context={propertyContext}
                    onClear={() => handleNewSession({ preserveInput: true })}
                  />
                  <div className="relative w-full">
                    <input
                      ref={inputRef}
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSubmit();
                      }}
                      placeholder="Ask a property question..."
                      disabled={questionLimitReached}
                      readOnly={isAnswering}
                      className="w-full text-base bg-white h-14 pl-4 pr-12 focus:outline-none disabled:cursor-not-allowed rounded-full border border-gray-300"
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSubmit();
                      }}
                      aria-label="Send question"
                      disabled={questionLimitReached}
                      aria-disabled={isAnswering}
                      className={`absolute top-1/2 right-4 -translate-y-1/2 h-8 w-8 rounded-full text-white flex items-center justify-center transition
                        ${questionLimitReached || isAnswering
                          ? "bg-gray-400 cursor-not-allowed"
                          : "bg-ht-cyan"
                        }`}
                    >
                      <HTGlyph name="send" size={16} />
                    </button>
                  </div>

                  <div className="border-t border-gray-200" />

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSearchWeb();
                      }}
                      className={`relative flex items-center justify-between text-sm px-4 py-2 rounded-lg transition-all duration-200 cursor-pointer select-none border-2 min-w-[140px] ${searchWeb
                        ? "bg-ht-purple border-ht-purple text-white hover:bg-ht-purple-light hover:border-ht-purple-light shadow-md"
                        : "bg-white border-gray-300 text-gray-700 hover:border-gray-400 hover:bg-gray-50"
                        }`}
                      style={{ WebkitTapHighlightColor: 'transparent' }}
                    >
                      <div className="flex items-center gap-2">
                        <HTGlyph name="globe" size={16} />
                        <span className="font-medium">Search the web</span>
                      </div>
                      <div className={`flex items-center gap-1 ml-2 px-2 py-0.5 rounded-full text-xs font-bold transition-all ${searchWeb
                        ? "bg-white/30 text-white"
                        : "bg-gray-200 text-gray-600"
                        }`}>
                        {searchWeb ? "ON" : "OFF"}
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-r from-sky-50 to-gray-50 border border-sky-100 rounded-xl p-4 mt-4 shrink-0">
                <div className="flex items-center gap-2">
                  <HTGlyph name="suggestion" size={20} className="text-ht-cyan flex-shrink-0" />
                  <p className="text-sm font-medium text-ht-dark">
                    You've got 3 months of unlimited questions, explore freely while it's active!
                  </p>
                </div>
              </div>

              {/* Removed remaining questions warning - limit removed */}
            </>
          )}

          {currentQuestionCount >= 1 &&
            !currentSession?.saved &&
            sessions.filter((s) => s.saved).length < 3 && (
              <div className="border border-sky-100 bg-sky-50 rounded-lg p-1 flex items-center justify-between mt-4 shrink-0">
                <div className="flex items-center space-x-3">
                  <div className="rounded-full p-2">
                    <span className="text-ht-cyan text-base">💾</span>
                  </div>
                  <div className="text-sm text-ht-cyan">
                    <strong>Save this session?</strong>
                    <span className="ml-1">You have</span>
                    <strong className="mx-1">
                      {3 - sessions.filter((s) => s.saved).length}
                    </strong>
                    <span>slots remaining.</span>
                  </div>
                </div>
                <button
                  onClick={handleSaveCurrentSession}
                  className="bg-ht-cyan text-white px-4 py-2 rounded-full text-sm"
                >
                  Save
                </button>
              </div>
            )}

          {/* Removed question limit reached warning - limit removed */}
        </div>
      </main>

      {saveSuccess && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 relative text-center">
            {/* Close button */}
            <button
              className="absolute top-4 right-4 text-gray-400 hover:text-black"
              onClick={() => setSaveSuccess(null)}
              aria-label="Close"
            >
              <HTGlyph name="close" size={20} />
            </button>

            {/* Success Icon */}
            <div className="flex items-center justify-center mb-4">
              <div className="bg-green-100 p-3 rounded-full">
                <HTGlyph name="success" size={20} className="text-green-500" />
              </div>
            </div>

            {/* Title */}
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              {saveSuccess.toLowerCase().includes("deleted")
                ? "Session Deleted!"
                : saveSuccess.toLowerCase().includes("note")
                  ? "Note Saved!"
                  : "Session Saved!"}
            </h2>

            {/* Message */}
            <p className="text-sm text-gray-600 mb-6">{saveSuccess}</p>
          </div>
        </div>
      )}

      {paywallModal && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 relative text-center">
            {/* Close button */}
            <button
              className="absolute top-4 right-4 text-gray-400 hover:text-black"
              onClick={() => setPaywallModal(null)}
              aria-label="Close"
            >
              x
            </button>

            {/* Icon */}
            <div className="flex items-center justify-center mb-4">
              <div className="bg-sky-50 p-2 rounded-full">
                <HTGlyph name="checklist" size={24} />
              </div>
            </div>

            {/* Title */}
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              {paywallModal.modalType === PAYWALL_MODAL_TYPES.SESSION
                ? "Session Save Limit Reached"
                : "Note Limit Reached"}
            </h2>

            {/* Message */}
            <p className="text-sm text-gray-600 mb-6">
              {paywallModal.modalType === PAYWALL_MODAL_TYPES.SESSION
                ? "You used up all your sessions. To save more, unlock the full experience. Upgrade to Pro and enjoy all the powerful features we offer."
                : `You currently have ${paywallModal.count} notes. To add more and unlock the full experience, upgrade to Pro and enjoy all the powerful features we offer.`}
            </p>

            {/* CTA Button */}
            <button
              disabled
              title="Pro tier launching soon."
              className="w-full bg-gray-400 text-white text-sm font-medium py-3 rounded-xl flex justify-center items-center gap-2 opacity-50 cursor-not-allowed"
            >
              Upgrade to Pro
              <span className="text-white">
                <HTGlyph name="premium" size={18} />
              </span>
            </button>
          </div>
        </div>
      )}

      {saveError && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 relative text-center">
            <button
              className="absolute top-4 right-4 text-gray-400 hover:text-black"
              onClick={() => setSaveError(null)}
              aria-label="Close"
            >
              x
            </button>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              Unable to Save
            </h2>
            <p className="text-sm text-gray-600 mb-6">{saveError}</p>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {sessionToDelete && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 relative">
            {/* Close button */}
            <button
              className="absolute top-4 right-4 text-gray-400 hover:text-black"
              onClick={cancelDeleteSession}
              aria-label="Close"
            >
              <HTGlyph name="close" size={20} />
            </button>

            {/* Warning Icon */}
            <div className="flex items-center justify-center mb-4">
              <div className="bg-red-100 p-3 rounded-full">
                <HTGlyph name="warning" size={24} className="text-red-500" />
              </div>
            </div>

            {/* Title */}
            <h2 className="text-lg font-semibold text-gray-900 mb-2 text-center">
              Delete Session?
            </h2>

            {/* Message */}
            <p className="text-sm text-gray-600 mb-6 text-center">
              Are you sure you want to delete this session? This action cannot be undone.
            </p>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={cancelDeleteSession}
                className="flex-1 bg-gray-100 text-gray-700 text-sm font-medium py-3 rounded-xl hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteSession}
                className="flex-1 bg-red-600 text-white text-sm font-medium py-3 rounded-xl hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
