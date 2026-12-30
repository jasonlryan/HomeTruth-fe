import HTGlyph from "./HTGlyph";
import { useEffect, useRef, useState } from "react";
import {
  getQuizAnswers,
  updateAllQuizAnswers,
} from "../api/api";

export default function QuizEditor() {
  const [answers, setAnswers] = useState([]);
  const [editing, setEditing] = useState(false);
  const [currentAnswers, setCurrentAnswers] = useState({});

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  
  // Add notification state
  const [notification, setNotification] = useState({ show: false, message: '', type: '' });

  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const showNotification = (message, type = 'success') => {
    setNotification({ show: true, message, type });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setNotification({ show: false, message: '', type: '' });
    }, 3000);
  };

  const generatePrefilledAnswers = (data) => {
    const prefills = {};
    for (const q of data) {
      const userAnswers = q.user_answer || [];
      if (q.type === "multiple_choice") {
        prefills[q.id] = userAnswers
          .filter((ua) => ua.is_answered && ua.option_id)
          .map((ua) => ua.option_id);
      } else if (q.type === "single_choice") {
        const answeredOption = userAnswers.find(
          (ua) => ua.is_answered && ua.option_id
        );
        prefills[q.id] = answeredOption?.option_id || null;
      } else if (q.type === "text") {
        const answer = userAnswers[0]?.answer;
        prefills[q.id] = Array.isArray(answer)
          ? answer.join(", ")
          : answer || "";
      } else if (q.type === "rating") {
        const answer = userAnswers[0]?.answer;
        prefills[q.id] = Array.isArray(answer) ? answer[0] : answer || "";
      }
    }
    return prefills;
  };

  useEffect(() => {
    const fetchAnswers = async () => {
      try {
        const answersRes = await getQuizAnswers();
        if (answersRes.success && Array.isArray(answersRes.data)) {
          setAnswers(answersRes.data);
        } else {
          setLoadFailed(true);
        }
      } catch (err) {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    };

    fetchAnswers();
  }, []);

  const toggleEditing = () => {
    if (!editing) setCurrentAnswers(generatePrefilledAnswers(answers));
    setEditing(!editing);
  };

  const handleAnswerChange = (questionId, value) => {
    setCurrentAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleSaveAll = async () => {
    if (loading) return; // Prevent multiple simultaneous saves
    
    const answerList = answers
      .map(question => ({ question, value: currentAnswers[question.id] }))
      .filter(({ value }) => Array.isArray(value) ? value.length > 0 : value != null && value !== "");

    // Omitting an answer from the batch leaves its stored value intact.
    const submitted = new Set(answerList.map(({ question }) => question.id));
    if (answers.some(q => !submitted.has(q.id) && q.user_answer?.some(row => row.is_answered))) {
      showNotification("Please replace your saved answers before saving. They can't be left blank.", "error");
      return;
    }
    if (!answerList.length) {
      showNotification("Enter at least one answer to save your profile.", "error");
      return;
    }

    setLoading(true);
    try {
      const { data } = await updateAllQuizAnswers(answerList);
      const saved = new Map((data.results || [])
        .filter(result => result.success && result.data)
        .map(result => [result.question_id, result.data]));

      // A mixed batch can commit some rows. Keep those for Cancel, but leave
      // the draft intact so the user can retry the remaining answers.
      setAnswers(answers.map(question => {
        const rows = saved.get(question.id);
        if (!rows) return question;
        const user_answer = (Array.isArray(rows) ? rows : [rows]).map(row => ({
          is_answered: true,
          answer: row.answer,
          option_id: row.option_id,
          option_text: question.options?.find(option => option.id === row.option_id)?.text,
        }));
        return { ...question, user_answer };
      }));
      if (!data.success || answerList.some(({ question }) => !saved.has(question.id))) {
        showNotification("Some profile answers could not be saved. Check your answers and try again.", "error");
        return;
      }
      showNotification("Profile saved!", "success");
      setEditing(false);
    } catch (err) {
      console.warn("Profile request did not complete");
      showNotification("An error occurred while saving. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  const renderEditableInput = (question) => {
    const value =
      currentAnswers[question.id] ??
      (question.type === "multiple_choice" ? [] : "");
    const options = question.options || [];

    if (String(question.id) === "5") {
      const imageOptions = {
        [options[0]?.id]: {
          label: "Visuals (e.g., charts, diagrams)",
          img: "/assets/visuals.png",
        },
        [options[1]?.id]: {
          label: "Bullet summaries",
          img: "/assets/bullets.png",
        },
        [options[2]?.id]: {
          label: "Narrative guides",
          img: "/assets/narrative.png",
        },
        [options[3]?.id]: {
          label: "Interactive Q&A",
          img: "/assets/interactive.png",
        },
      };

      return (
        <div className="grid grid-cols-2 gap-4 max-w-md mx-auto mt-4">
          {options.map((opt) => {
            const isSelected = value === opt.id;
            const meta = imageOptions[opt.id] || { label: opt.text, img: null };

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleAnswerChange(question.id, opt.id)}
                className={`flex flex-col items-center justify-center h-36 w-36 rounded-lg border transition-all text-center px-2 py-2 text-sm font-medium shadow-sm ${
                  isSelected
                    ? "bg-sky-50 border-ht-cyan ring-2 ring-sky-50"
                    : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {meta.img && (
                  <img
                    src={meta.img}
                    alt={meta.label}
                    className="w-8 h-8 object-contain mb-2"
                  />
                )}
                <input
                  type="radio"
                  checked={isSelected}
                  readOnly
                  className="mb-1 sr-only"
                />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      );
    }

    if (String(question.id) === "6") {
      return (
        <div className="flex justify-between gap-4 mt-4 max-w-xl mx-auto">
          {options.map((opt) => {
            const isSelected = value === opt.id;
            return (
              <label
                key={opt.id}
                className="flex flex-col items-center text-sm cursor-pointer"
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  checked={isSelected}
                  onChange={() => handleAnswerChange(question.id, opt.id)}
                  className="appearance-none w-5 h-5 border-2 rounded-full checked:border-[6px] border-ht-cyan checked:border-ht-cyan transition mb-1"
                />
                <span
                  className={`mt-1 ${
                    isSelected ? "text-black font-medium" : "text-gray-600"
                  }`}
                >
                  {opt.text}
                </span>
              </label>
            );
          })}
        </div>
      );
    }

    if (
      (!options || options.length === 0) &&
      (question.type === "multiple_choice" || question.type === "single_choice")
    ) {
      return (
        <p className="text-red-600 mt-2">
          ⚠️ Missing options for this question
        </p>
      );
    }

    if (question.type === "multiple_choice") {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
  {options.map((opt) => {
    const isSelected = Array.isArray(value) && value.includes(opt.id);

    return (
      <button
        key={opt.id}
        type="button"
        onClick={() => {
          const updated = isSelected
            ? value.filter((id) => id !== opt.id)
            : [...value, opt.id];
          handleAnswerChange(question.id, updated);
        }}
        className={`w-full flex items-center justify-start px-4 py-4 border rounded-md transition text-sm font-medium ${
          isSelected
            ? "bg-sky-50 border-sky-50 text-ht-cyan"
            : "border-gray-300 text-gray-700 hover:bg-gray-50"
        }`}
      >
        {/* custom checkbox */}
        <span
          className={`mr-2 inline-flex items-center justify-center w-4 h-4 rounded border ${
            isSelected
              ? "bg-ht-cyan border-ht-cyan"
              : "border-gray-300"
          }`}
        >
          {isSelected && (
            <HTGlyph name="check" size={12} className="text-white" />
          )}
        </span>

        {opt.text}
      </button>
    );
  })}
</div>

      );
    }

    if (question.type === "single_choice") {
      return (
        <div className="space-y-2">
          {options.map((opt) => {
            const isSelected = value === opt.id;
            return (
              <label
                key={opt.id}
                className={`block cursor-pointer p-3 border rounded-md transition ${
                  isSelected
                    ? "bg-sky-50 border-sky-50 text-black"
                    : "border-gray-300 hover:bg-gray-50"
                }`}
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  checked={isSelected}
                  onChange={() => handleAnswerChange(question.id, opt.id)}
                  className="mr-2"
                />
                <span>{opt.text}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (question.type === "text") {
      return (
        <textarea
          className="w-full border rounded p-2 min-h-[80px]"
          placeholder="Enter your answer..."
          value={value}
          onChange={(e) => handleAnswerChange(question.id, e.target.value)}
        />
      );
    }

    if (question.type === "rating") {
      return (
        <div className="space-y-2">
  {/* range slider */}
  <input
    type="range"
    min={question.options[0]?.text || "1"}
    max={question.options[1]?.text || "10"}
    value={value || question.options[0]?.text || "1"}
    onChange={(e) =>
      handleAnswerChange(question.id, Number(e.target.value))
    }
    className="
      w-full h-2 rounded-lg appearance-none cursor-pointer 
      bg-gray-200 accent-ht-cyan
    "
  />

  {/* labels */}
  <div className="flex justify-between text-sm text-gray-600">
    <span>{question.options[0]?.text || "1"}</span>
    <span className="font-medium text-ht-cyan">
      Current: {value || question.options[0]?.text || "1"}
    </span>
    <span>{question.options[1]?.text || "10"}</span>
  </div>

  {/* number input */}
  <input
    type="number"
    min={question.options[0]?.text || "1"}
    max={question.options[1]?.text || "10"}
    value={value}
    onChange={(e) =>
      handleAnswerChange(question.id, Number(e.target.value))
    }
    className="
      w-full border rounded-md p-2 mt-2 
      focus:ring-2 focus:ring-ht-cyan focus:border-ht-cyan
    "
    placeholder={`Enter a value between ${
      question.options[0]?.text || "1"
    } and ${question.options[1]?.text || "10"}`}
  />
</div>

      );
    }

    return (
      <span className="italic text-red-500">Unsupported question type</span>
    );
  };

  const renderReadOnlyAnswer = (question) => {
    const userAnswers = question.user_answer || [];

    if (question.type === "text" || question.type === "rating") {
      const answer = userAnswers[0]?.answer;
      return answer ? (
        answer.toString()
      ) : (
        <span className="italic text-gray-400">No answer</span>
      );
    }

    if (question.type === "multiple_choice") {
      const selected = userAnswers
        .filter((ua) => ua.is_answered && ua.option_text)
        .map((ua) => ua.option_text);
      return selected.length ? (
        <div className="flex flex-wrap gap-2">
          {selected.map((text, i) => (
            <span
              key={i}
              className="px-3 py-1 bg-sky-50 text-black text-sm rounded-md"
            >
              {text}
            </span>
          ))}
        </div>
      ) : (
        <span className="italic text-gray-400">No answer</span>
      );
    }

    if (question.type === "single_choice") {
      const selected = userAnswers.find(
        (ua) => ua.is_answered && ua.option_text
      );
      return selected ? (
        <span className="inline-block px-3 py-1 bg-sky-50 text-black text-sm rounded-full">
          {selected.option_text}
        </span>
      ) : (
        <span className="italic text-gray-400">No answer</span>
      );
    }

    return <span className="italic text-red-500">Unsupported type</span>;
  };

  return (
    <div className="p-6 rounded-xl w-full max-w-full">
      <div className="flex justify-between items-center mb-6 px-4 py-3 rounded-md bg-white border-gray-200 shadow-sm">
        <h2 className="text-2xl">Your profile</h2>
        <button
          className={`text-sm font-medium rounded-md px-4 py-2 transition 
    ${
      editing
        ? "text-ht-cyan border border-ht-cyan hover:bg-sky-50"
        : "text-white bg-ht-cyan hover:bg-ht-cyan-light"
    }`}
          disabled={loading || loadFailed || !answers.length}
          onClick={toggleEditing}
        >
          {editing ? "Cancel" : "Edit"}
        </button>
      </div>

      {loadFailed && <p role="alert">Unable to load your profile. Please refresh and try again.</p>}
      {notification.show && (
        <div className={`mb-4 p-4 rounded-lg border-l-4 ${
          notification.type === 'success' 
            ? 'bg-green-50 border-green-400 text-green-700' 
            : 'bg-red-50 border-red-400 text-red-700'
        }`}>
          <div className="flex items-center">
            <div className="flex-shrink-0">
              {notification.type === 'success' ? (
                <HTGlyph name="success" size={20} className="text-green-400" />
              ) : (
                <HTGlyph name="error" size={20} className="text-red-400" />
              )}
            </div>
            <div className="ml-3">
              <p className="text-sm font-medium">{notification.message}</p>
            </div>
            <div className="ml-auto pl-3">
              <button aria-label="Dismiss profile message"
                onClick={() => setNotification({ show: false, message: '', type: '' })}
                className="inline-flex text-gray-400 hover:text-gray-600"
              >
                <HTGlyph name="close" size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      <fieldset disabled={loading} className="space-y-6">
        {answers.map((item) => (
          <div
            key={item.id}
            className="bg-white shadow-md rounded-xl p-6 border border-gray-100"
          >
            <p className="text-base font-semibold text-gray-900 mb-2 ">
              {item.question_text}
            </p>
            <div className="mt-2 text-sm text-gray-700 max-w-xl">
              {editing ? (
                <>
                  {renderEditableInput(item)}
                </>
              ) : (
                renderReadOnlyAnswer(item)
              )}
            </div>
          </div>
        ))}
      </fieldset>
      {editing && (
        <div className="mt-6 text-right">
          <button
            onClick={handleSaveAll}
            disabled={loading}
            className={`text-sm font-medium px-6 py-2 rounded transition ${
              loading 
                ? "bg-gray-400 text-white cursor-not-allowed"
                : "bg-ht-cyan hover:bg-ht-cyan-light text-white"
            }`}
          >
            {loading ? "Saving..." : "Save profile"}
          </button>
        </div>
      )}
    </div>
  );
}
