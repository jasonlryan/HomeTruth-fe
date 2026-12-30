import { getErrorMessage } from "../utils/knowledgeError";
import useDocumentLibrary from "../hooks/useDocumentLibrary";
import IndexedRecords from "./IndexedRecords";
import HTGlyph from "../components/HTGlyph";
import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { addKnowledgeBaseEntry, getKnowledgeBaseStats, deleteKnowledgeBaseDocument, downloadKnowledgeBaseDocument } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { downloadKnowledgeText } from "../utils/downloadKnowledgeText";

export default function KnowledgeBaseAdmin() {
  const navigate = useNavigate();
  const { user, loading, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [urlInputs, setUrlInputs] = useState([{ id: 1, url: "" }]);
  const nextUrlId = useRef(2);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [priority, setPriority] = useState("Normal");
  const [source, setSource] = useState("");
  const [tags, setTags] = useState([]);
  const [customTag, setCustomTag] = useState("");
  const downloadRequest = useRef(null);
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");
  const [showDocumentLibrary, setShowDocumentLibrary] = useState(false);
  const {
    documents, documentsLoading, documentsError, currentPage, totalPages, total,
    submittedSearch, search, setCurrentPage, refresh,
  } = useDocumentLibrary(showDocumentLibrary);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState("");
  const [deletingDocId, setDeletingDocId] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [docToDelete, setDocToDelete] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => downloadRequest.current?.abort();
  }, [showDocumentLibrary, showAddForm, submittedSearch, currentPage, user?.id]);

  // Check if user is admin
  useEffect(() => {
    if (!loading) {
      const userRole = user?.role || localStorage.getItem("user_role");
      if (!user || userRole !== "admin") {
        // User is not admin, redirect to dashboard
        navigate("/dashboard", { replace: true });
      }
    }
  }, [user, loading, navigate]);

  // Show nothing while checking or if not admin
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ht-purple mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  const userRole = user?.role || localStorage.getItem("user_role");
  if (!user || userRole !== "admin") {
    return null; // Don't render anything if not admin
  }

  const suggestedTags = [
    "homebuying",
    "mortgage",
    "legal",
    "first-time-buyer",
    "uk",
    "property",
    "survey",
    "costs",
    "process"
  ];

  const handleSearch = () => search(searchQuery);
  const clearSearch = () => {
    setSearchQuery("");
    search("");
  };

  const resetEntry = () => {
    setSelectedFile(null);
    setUrlInputs([{ id: 1, url: "" }]);
    nextUrlId.current = 2;
    setTitle("");
    setContent("");
    setCategory("");
    setDocumentId("");
    setPriority("Normal");
    setSource("");
    setTags([]);
    setCustomTag("");
  };

  const handleAddKnowledge = () => {
    resetEntry();
    setSubmitError("");
    setSubmitSuccess("");
    setShowAddForm(true);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      const validTypes = [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain",
      ];
      const maxSize = 10 * 1024 * 1024; // 10MB

      if (!validTypes.includes(file.type) || !/\.(pdf|docx|txt)$/i.test(file.name) || file.size > maxSize) {
        setSelectedFile(null);
        setSubmitError("Invalid file. Only PDF, DOCX, and TXT files up to 10MB are allowed.");
        // Reset the file input so user can select a different file
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        return;
      }
      setSelectedFile(file);
      setSubmitError("");
    }
  };

  const handleAddSuggestedTag = (tag) => {
    if (!tags.includes(tag)) {
      setTags([...tags, tag]);
    }
  };

  const handleRemoveTag = (tagToRemove) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  const handleAddCustomTag = () => {
    const tag = customTag.trim();
    if (tag && !tags.includes(tag)) {
      setTags([...tags, tag]);
      setCustomTag("");
    }
  };

  const handleAddUrlField = () => {
    setUrlInputs([...urlInputs, { id: nextUrlId.current++, url: "" }]);
  };

  const handleRemoveUrlField = (index) => {
    if (urlInputs.length > 1) {
      setUrlInputs(urlInputs.filter((_, i) => i !== index));
    }
  };

  const handleUrlInputChange = (index, value) => {
    const newUrls = [...urlInputs];
    newUrls[index] = { ...newUrls[index], url: value };
    setUrlInputs(newUrls);
  };

  const handleAISuggestMetadata = () => {
    // TODO: Implement AI metadata suggestion
  };

  const handleSubmit = async () => {
    if (submitting.current) return;
    setSubmitError("");
    setSubmitSuccess("");

    // Validation - All fields are required
    if (!title.trim()) {
      setSubmitError("Please enter a title.");
      return;
    }

    if (!category.trim()) {
      setSubmitError("Please enter a category.");
      return;
    }

    if (!documentId.trim()) {
      setSubmitError("Please enter a document ID.");
      return;
    }

    if (!source.trim()) {
      setSubmitError("Please enter a source.");
      return;
    }

    if (tags.length === 0) {
      setSubmitError("Please add at least one tag.");
      return;
    }

    // Get all non-empty URLs
    const urls = urlInputs
      .map(({ id, url }) => ({ id, url: url.trim() }))
      .filter(row => row.url);

    // At least one of URL, file, or content must be provided
    if (urls.length === 0 && !selectedFile && !content.trim()) {
      setSubmitError("Please provide either a URL, upload a document, or enter content.");
      return;
    }

    if (selectedFile && (urls.length || content.trim())) {
      setSubmitError("Add the file separately from URLs or typed content.");
      return;
    }

    // Validate URLs if provided
    if (urls.some(({ url }) => !/^https?:\/\//i.test(url))) {
      setSubmitError("Please enter valid URLs (must start with http:// or https://).");
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    try {

      // Process multiple URLs - submit each URL separately
      if (urls.length > 0) {
        let successCount = 0;
        let errorCount = 0;
        const errors = [];
        const failedUrls = [];

        for (const { id, url } of urls) {
          try {
            // Prepare payload for each URL
            const payload = {
              title: title.trim(),
              category: category.trim() || undefined,
              documentId: `${documentId.trim()}_${id}`,
              priority: priority || "Normal",
              source: source.trim() || undefined,
              tags: tags.length > 0 ? tags : undefined,
              url: url,
            };

            // If content is provided, add it to payload
            if (content.trim()) {
              payload.content = content.trim();
            }

            // Call the API to add knowledge base entry for this URL
            await addKnowledgeBaseEntry(payload);
            successCount++;
          } catch (error) {
            console.error(`Error adding URL ${url}:`, error);
            errorCount++;
            failedUrls.push({ id, url });
            errors.push(`${url}: ${getErrorMessage(error, "Failed to add")}`);
          }
        }

        // Show success/error message based on results
        if (successCount > 0 && errorCount === 0) {
          setSubmitSuccess(`Successfully added ${successCount} URL${successCount > 1 ? 's' : ''} to knowledge base!`);
        } else if (successCount > 0 && errorCount > 0) {
          setSubmitSuccess(`Successfully added ${successCount} URL${successCount > 1 ? 's' : ''}, but ${errorCount} failed.`);
          setUrlInputs(failedUrls);
          refresh();
          return setSubmitError(`Failed URLs:\n${errors.join('\n')}`);
        } else {
          setSubmitError(`Failed to add URLs:\n${errors.join('\n')}`);
          return;
        }

        finishEntry();
        return;
      }

      // If no URLs, proceed with file/content submission
      // Prepare payload for knowledge base API
      const payload = {
        title: title.trim(),
        category: category.trim() || undefined,
        documentId: documentId.trim() || undefined,
        priority: priority || "Normal",
        source: source.trim() || undefined,
        tags: tags.length > 0 ? tags : undefined,
      };

      if (selectedFile) {
        const form = new FormData();
        form.append("document", selectedFile);
        for (const [key, value] of Object.entries(payload)) {
          if (value !== undefined) form.append(key, Array.isArray(value) ? JSON.stringify(value) : value);
        }
        await addKnowledgeBaseEntry(form);
      } else {
        await addKnowledgeBaseEntry({ ...payload, content: content.trim() });
      }

      setSubmitSuccess("Knowledge entry added successfully!");
      finishEntry();
    } catch (error) {
      console.error("Error adding knowledge entry:", error);
      setSubmitError(getErrorMessage(error, "Failed to add knowledge entry. Please try again."));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const finishEntry = () => {
    resetEntry();
    setShowAddForm(false);
    setShowDocumentLibrary(true);
    setShowStats(false);
    refresh();
  };

  const handleCancel = () => {
    resetEntry();
    setShowAddForm(false);
    setSubmitError("");
    setSubmitSuccess("");
  };

  const handleDocumentLibraryClick = () => {
    setShowDocumentLibrary(true);
    setShowAddForm(false);
    setShowStats(false);
  };

  const handleDownloadDocument = async (doc) => {
    downloadRequest.current?.abort();
    const controller = new AbortController();
    downloadRequest.current = controller;
    setSubmitError("");
    setSubmitSuccess("");
    try {
      const response = await downloadKnowledgeBaseDocument(doc.id, controller.signal);
      if (controller.signal.aborted) return;
      downloadKnowledgeText(response.data, doc.title);
      setSubmitSuccess("Document text downloaded.");
    } catch {
      if (controller.signal.aborted) return;
      setSubmitError("Document text could not be downloaded. Refresh the library and try again.");
    }
  };

  const handleDeleteClick = (doc) => {
    setDocToDelete(doc);
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!docToDelete) return;

    const docId = docToDelete.id || docToDelete.document_id || docToDelete.document_hash;
    downloadRequest.current?.abort();
    setSubmitSuccess("");
    setSubmitError("");
    setDeletingDocId(docId);
    setShowDeleteModal(false);
    
    try {
      await deleteKnowledgeBaseDocument(docId);
      
      refresh();

      // Show success message
      setSubmitSuccess("Document deleted successfully!");
    } catch (error) {
      console.error("Error deleting document:", error);
      setSubmitError(getErrorMessage(error, "Failed to delete document."));
    } finally {
      setDeletingDocId(null);
      setDocToDelete(null);
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
    setDocToDelete(null);
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateString;
    }
  };


  const fetchStats = async () => {
    setStatsLoading(true);
    setStatsError("");
    try {
      const response = await getKnowledgeBaseStats();
      const statsData = response?.data || {};
      
      // Transform API response to match component structure
      const transformedStats = {
        totalRecords: statsData.total_records || 0,
        generalNamespace: statsData.general_namespace || 0,
        embeddingDimension: statsData.embedding_dimension || 768,
        totalDocuments: statsData.total_documents || 0,
        totalChunks: statsData.total_chunks || 0,
        vectorStoreStatus: statsData.vector_store_status || "unknown",
        namespaces: (statsData.namespace_breakdown || []).map(ns => ({
          name: ns.namespace || ns.name,
          vectorCount: ns.vector_count || ns.vectorCount || 0,
        })),
        vectorStoreInfo: statsData.vector_store_info || {},
        updatedAt: statsData.updated_at,
        updatedAtFormatted: statsData.updated_at_formatted,
      };
      
      setStats(transformedStats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      setStatsError(getErrorMessage(error, "Failed to load statistics."));
    } finally {
      setStatsLoading(false);
    }
  };

  const handleViewStatsClick = () => {
    setShowStats(true);
    setShowDocumentLibrary(false);
    if (!stats) {
      fetchStats();
    }
  };

  const quickActions = [
    {
      title: "Source documents",
      description: "Review uploaded sources and manage deletions.",
      icon: "folder",
      onClick: handleDocumentLibraryClick,
    },
    {
      title: "Index statistics",
      description: "Check indexing capacity and recent ingestion activity.",
      icon: "database",
      onClick: handleViewStatsClick,
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 px-8 py-8">
      {/* Header Section */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-ht-purple flex items-center justify-center">
            <HTGlyph name="database" size={20} className="text-white " />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Knowledge index</h1>
            <p className="text-gray-500 text-sm mt-0.5">
              Inspect the shared Qdrant index used by Ask HomeTruth.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/" className="text-sm text-[var(--color-accent)] underline">View public site</Link>
          <button
            disabled={showAddForm}
            onClick={handleAddKnowledge}
            className="bg-ht-purple hover:bg-ht-purple-light text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            <HTGlyph name="add" size={16} />
            Add Knowledge
          </button>
          <button
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
            className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            <HTGlyph name="logout" size={16} />
            Logout
          </button>
        </div>
      </div>

      {/* Show Add Form or Regular Content */}
      {showAddForm ? (
        /* Add New Knowledge Form */
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8">
          {/* Form Header */}
          <div className="flex items-center gap-3 mb-6">
            <HTGlyph name="upload" size={24} className="text-ht-purple " />
            <h2 className="text-xl font-semibold text-gray-900">Add New Knowledge</h2>
          </div>

          <fieldset disabled={isSubmitting} className="space-y-6">
            {/* URLs to Scrape - Multi-Link Upload */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  Enter URLs to Scrape <span className="text-xs text-gray-500">(at least one of URL, File, or Content required)</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddUrlField}
                  className="text-xs text-ht-purple hover:text-ht-purple-light bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded transition-colors flex items-center gap-1"
                >
                  <HTGlyph name="add" size={16} />
                  Add URL
                </button>
              </div>
              <div className="space-y-2">
                {urlInputs.map(({ id, url }, index) => (
                  <div key={id} className="flex items-center gap-2">
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => handleUrlInputChange(index, e.target.value)}
                      placeholder="https://example.com/article"
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple"
                    />
                    {urlInputs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveUrlField(index)}
                        className="p-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        title="Remove URL"
                      >
                        <HTGlyph name="delete" size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Each URL will be processed separately as a knowledge base entry.
              </p>
            </div>

            {/* Upload Document */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Upload to the shared knowledge base <span className="text-xs text-gray-500">(PDF, DOCX or TXT up to 10 MB)</span>
              </label>
              <div className="flex items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileSelect}
                  accept=".pdf,.docx,.txt"
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                >
                  Choose File
                </button>
                <span className="text-sm text-gray-500">
                  {selectedFile ? selectedFile.name : "No file chosen"}
                </span>
                {selectedFile && (
                  <button type="button" className="text-sm underline" onClick={() => {
                    setSelectedFile(null);
                    fileInputRef.current.value = "";
                  }}>
                    Remove file
                  </button>
                )}
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., First-time Buyer Checklist"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple"
              />
            </div>

            {/* Content with Suggest metadata */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  Content <span className="text-xs text-gray-500">(at least one of URL, File, or Content required)</span>
                </label>
                <button
                  onClick={handleAISuggestMetadata}
                  className="text-xs text-gray-500 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
                >
                  Suggest metadata
                </button>
              </div>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Enter the knowledge content here..."
                rows={8}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple resize-none"
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Category <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Buying Process, Legal, Financial, Property Types"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple"
              />
            </div>

            {/* Document ID and Priority (side by side) */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Document ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                  placeholder="e.g., lease_agreement_001"
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Priority <span className="text-red-500">*</span>
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple bg-white"
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            {/* Source */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Source <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g., Government Website, Legal Firm, Internal"
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple"
              />
            </div>

            {/* Tags */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tags <span className="text-red-500">*</span>
              </label>
              <p className="text-xs text-gray-500 mb-3">Suggested tags (click to add):</p>
              <div className="flex flex-wrap gap-2 mb-3">
                {suggestedTags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => handleAddSuggestedTag(tag)}
                    disabled={tags.includes(tag)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors flex items-center gap-1 ${
                      tags.includes(tag)
                        ? "bg-purple-50 text-ht-purple cursor-not-allowed"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    <HTGlyph name="add" size={16} />
                    {tag}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="Add tag and press Enter"
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ht-purple"
                />
                <button
                  onClick={handleAddCustomTag}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                >
                  Add
                </button>
              </div>
              {/* Selected Tags */}
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-purple-50 text-ht-purple rounded-full text-xs font-medium"
                    >
                      {tag}
                      <button aria-label="Remove tag"
                        onClick={() => handleRemoveTag(tag)}
                        className="hover:text-purple-900"
                      >
                        <HTGlyph name="close" size={16} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Error Message */}
            {submitError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-600">{submitError}</p>
              </div>
            )}

            {/* Success Message */}
            {submitSuccess && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm text-green-600">{submitSuccess}</p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-ht-cyan hover:bg-ht-cyan-light text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                    Adding...
                  </>
                ) : (
                  "Add to Knowledge Base"
                )}
              </button>
              <button
                onClick={handleCancel}
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </div>
      ) : (
        <>
          <IndexedRecords />
          {/* Quick Actions Section */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Quick Actions</h2>
              <p className="text-gray-500 text-sm">
                Manage sources, ingestion and indexing.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {quickActions.map((action) => (
                <button
                  key={action.title}
                  onClick={action.onClick}
                  className="bg-white border border-gray-200 rounded-lg p-5 text-left hover:shadow-md transition-shadow hover:border-purple-300 disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  <div className="w-10 h-10 rounded-lg bg-gray-50 flex items-center justify-center mb-3">
                    <HTGlyph name={action.icon} size={20} className="text-gray-600" />
                  </div>
                  <h3 className="text-base font-semibold text-gray-900 mb-1.5">
                    {action.title}
                  </h3>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    {action.description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Source documents Section */}
          {showDocumentLibrary && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mt-8">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <HTGlyph name="folder" size={24} className="text-ht-purple " />
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">Source documents</h2>
                    <p className="text-sm text-gray-600 mt-1">
                      Browse uploaded knowledge files, inspect metadata, and delete specific documents when they go out of date.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={refresh}
                    disabled={documentsLoading}
                    className="text-gray-500 hover:text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <HTGlyph name="refresh" size={16} />
                    Refresh
                  </button>
                  <button
                    onClick={() => setShowDocumentLibrary(false)}
                    className="text-gray-500 hover:text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2"
                  >
                    <HTGlyph name="close" size={16} />
                    Hide
                  </button>
                </div>
              </div>

              {/* Search Knowledge Base Section */}
              <div className="bg-gray-50 rounded-lg border border-gray-200 p-4 mb-6">
                <div className="flex items-center gap-2 mb-3">
                  <HTGlyph name="search" size={20} className="text-gray-500 " />
                  <h3 className="text-base font-semibold text-gray-900">Search Documents</h3>
                </div>
                
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleSearch();
                      }
                    }}
                    aria-label="Search documents"
                    placeholder="Search by title, tags, document ID, category, or source..."
                    className="flex-1 text-sm bg-white h-10 pl-4 pr-4 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
                  />
                  <button
                    onClick={handleSearch}
                    className="bg-ht-cyan hover:bg-ht-cyan-light text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
                  >
                    Search
                  </button>
                  {(searchQuery || submittedSearch) && (
                    <button
                      onClick={clearSearch}
                      className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                    >
                      <HTGlyph name="close" size={16} />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Success/Error Messages */}
              {submitSuccess && (
                <div className="mb-4 bg-green-50 border border-green-200 rounded-lg p-3">
                  <p className="text-green-600 text-sm">{submitSuccess}</p>
                </div>
              )}
              {submitError && (
                <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-red-600 text-sm">{submitError}</p>
                </div>
              )}

              {documentsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ht-purple mx-auto mb-4"></div>
                    <p className="text-gray-600">Loading documents...</p>
                  </div>
                </div>
              ) : documentsError ? (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                  <p className="text-red-600">{documentsError}</p>
                  <button
                    onClick={refresh}
                    className="mt-2 text-sm text-red-700 hover:text-red-900 underline"
                  >
                    Try again
                  </button>
                </div>
              ) : (submittedSearch && documents.length === 0) ? (
                <div className="text-center py-12">
                  <HTGlyph name="search-empty" size={48} className="text-gray-300 mb-4 block" />
                  <p className="text-gray-500 text-lg mb-2">No documents found</p>
                  <p className="text-gray-400 text-sm">No documents match your search query "{submittedSearch}".</p>
                  <button
                    onClick={clearSearch}
                    className="mt-4 text-sm text-ht-cyan hover:text-ht-cyan-light underline"
                  >
                    Clear search
                  </button>
                </div>
              ) : documents.length === 0 ? (
                <div className="text-center py-12">
                  <HTGlyph name="folder-empty" size={48} className="text-gray-300 mb-4 block" />
                  <p className="text-gray-500 text-lg mb-2">No documents found</p>
                  <p className="text-gray-400 text-sm">Documents uploaded to the knowledge base will appear here.</p>
                </div>
              ) : (
                <>
                  {/* Search Results Indicator */}
                  {submittedSearch && (
                    <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between">
                      <p className="text-sm text-ht-cyan">
                        Found {total} document{total !== 1 ? 's' : ''} matching "{submittedSearch}"
                      </p>
                      <button
                        onClick={clearSearch}
                        className="text-sm text-ht-cyan hover:text-ht-cyan-light underline"
                      >
                        Clear search
                      </button>
                    </div>
                  )}
                  {/* Documents List */}
                  <div className="space-y-3">
                    {documents.map((doc, index) => (
                      <div
                        key={doc.id || doc.document_id || doc.document_hash || `doc-${index}`}
                        className="bg-gray-50 border border-gray-200 rounded-lg p-4 hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            {/* Document Title and ID */}
                            <div className="flex items-start gap-2 mb-3">
                              <HTGlyph name="document" size={20} className="text-gray-600  mt-0.5" />
                              <div className="flex-1 min-w-0">
                                <h3 className="text-sm font-semibold text-gray-900 mb-1">
                                  {doc.title || "Untitled"}
                                </h3>
                                <p className="text-xs text-gray-500 font-mono truncate">
                                  {doc.document_id || doc.document_hash || "—"}
                                </p>
                              </div>
                            </div>

                            {/* Metadata Row */}
                            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600">
                              {/* Chunks */}
                              <div className="flex items-center gap-1">
                                <HTGlyph name="link" size={16} />
                                <span>{doc.chunks_count || 0} chunks</span>
                              </div>

                              {/* Namespace/Tags */}
                              {doc.entry_method === "url_scrape" || doc.source_url ? (
                                <div className="flex items-center gap-1 flex-wrap">
                                  <HTGlyph name="link" size={16} />
                                  {doc.entry_method === "url_scrape" ? (
                                    <span className="text-xs bg-gray-200 px-2 py-0.5 rounded">urls</span>
                                  ) : doc.tags && doc.tags.length > 0 ? (
                                    doc.tags.map((tag, tagIdx) => (
                                      <span key={tagIdx} className="text-xs bg-gray-200 px-2 py-0.5 rounded">
                                        {tag}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-xs bg-gray-200 px-2 py-0.5 rounded">general</span>
                                  )}
                                </div>
                              ) : doc.tags && doc.tags.length > 0 ? (
                                <div className="flex items-center gap-1 flex-wrap">
                                  {doc.tags.map((tag, tagIdx) => (
                                    <span key={tagIdx} className="text-xs bg-gray-200 px-2 py-0.5 rounded">
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              ) : null}

                              {/* Processed Date */}
                              <div className="flex items-center gap-1">
                                <HTGlyph name="calendar" size={16} />
                                <span>{formatDate(doc.processed_at_raw || doc.created_at)}</span>
                              </div>

                              {/* File Type */}
                              <div className="flex items-center gap-1">
                                <HTGlyph name="document" size={16} />
                                <span>{doc.file_type || doc.file_extension || "—"}</span>
                              </div>

                              {/* Source URL */}
                              {doc.source_url && (
                                <div className="flex items-center gap-1">
                                  <HTGlyph name="globe" size={16} />
                                  <a
                                    href={doc.source_url.startsWith("http") ? doc.source_url : `https://${doc.source_url}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-ht-cyan hover:underline truncate max-w-xs"
                                    title={doc.source_url}
                                  >
                                    {doc.source_url.replace(/^https?:\/\//, "").replace(/^www\./, "")}
                                  </a>
                                </div>
                              )}

                              {/* Status Badge */}
                              {doc.entry_method === "manual_entry" && (
                                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">new</span>
                              )}
                            </div>
                          </div>

                          {/* Action Buttons - Stacked Vertically */}
                          <div className="flex flex-col gap-2 ml-4">
                            <button
                              disabled={!doc.text_available}
                              onClick={() => handleDownloadDocument(doc)}
                              className="px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                            >
                              <HTGlyph name="download" size={16} />
                              {doc.text_available ? "Download text" : "Text unavailable"}
                            </button>
                            <button
                              onClick={() => handleDeleteClick(doc)}
                              disabled={deletingDocId === (doc.id || doc.document_id || doc.document_hash)}
                              className="px-3 py-1.5 bg-white hover:bg-red-50 text-red-600 border border-red-300 rounded text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {deletingDocId === (doc.id || doc.document_id || doc.document_hash) ? (
                                <>
                                  <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-red-600"></span>
                                  Deleting...
                                </>
                              ) : (
                                <>
                                  <HTGlyph name="delete" size={16} />
                                  Delete
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-200">
                      <button
                        onClick={() => setCurrentPage(currentPage - 1)}
                        disabled={currentPage === 1}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Previous
                      </button>
                      <span className="text-sm text-gray-600">
                        Page {currentPage} of {totalPages}
                      </span>
                      <button
                        onClick={() => setCurrentPage(currentPage + 1)}
                        disabled={currentPage >= totalPages}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Knowledge Base Stats Section */}
          {showStats && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mt-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <HTGlyph name="database" size={24} className="text-ht-purple " />
                  <h2 className="text-xl font-semibold text-gray-900">Knowledge Base Stats</h2>
                </div>
                <div className="flex items-center gap-3">
                  {stats && stats.updatedAtFormatted && (
                    <span className="text-sm text-gray-500">
                      Updated {stats.updatedAtFormatted}
                    </span>
                  )}
                  <button
                    onClick={fetchStats}
                    disabled={statsLoading}
                    className="text-gray-500 hover:text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <HTGlyph name="refresh" size={16} />
                    Refresh
                  </button>
                  <button
                    onClick={() => setShowStats(false)}
                    className="text-gray-500 hover:text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2"
                  >
                    <HTGlyph name="close" size={16} />
                    Hide
                  </button>
                </div>
              </div>

              <p className="text-sm text-gray-600 mb-6">
                Snapshot of your Pinecone index health and recent uploads
              </p>

              {statsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ht-purple mx-auto mb-4"></div>
                    <p className="text-gray-600">Loading statistics...</p>
                  </div>
                </div>
              ) : statsError ? (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <p className="text-red-600">{statsError}</p>
                  <button
                    onClick={fetchStats}
                    className="mt-2 text-sm text-red-700 hover:text-red-900 underline"
                  >
                    Try again
                  </button>
                </div>
              ) : stats ? (
                <>
                  {/* Stats Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    {/* Total Records */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
                      <div className="text-3xl font-bold text-ht-cyan mb-2">
                        {stats.totalRecords.toLocaleString()}
                      </div>
                      <div className="text-sm text-ht-cyan font-medium">Total Records</div>
                      <div className="text-xs text-ht-cyan-light mt-1">Combined across all namespaces</div>
                    </div>

                    {/* General Namespace */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6">
                      <div className="text-3xl font-bold text-gray-700 mb-2">
                        {stats.generalNamespace.toLocaleString()}
                      </div>
                      <div className="text-sm text-gray-600 font-medium">General Namespace</div>
                      <div className="text-xs text-gray-500 mt-1">Vectors stored for application defaults</div>
                    </div>

                    {/* Embedding Dimension */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6">
                      <div className="text-3xl font-bold text-gray-700 mb-2">
                        {stats.embeddingDimension.toLocaleString()}
                      </div>
                      <div className="text-sm text-gray-600 font-medium">Embedding Dimension</div>
                      <div className="text-xs text-gray-500 mt-1">Model vector size for this index</div>
                    </div>
                  </div>

                  {/* Namespace Breakdown Table */}
                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">
                      Namespace breakdown
                    </h3>
                    <p className="text-xs text-gray-500 mb-4">
                      Track how content is distributed across namespaces.
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">NAMESPACE</th>
                            <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">VECTOR COUNT</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.namespaces && stats.namespaces.length > 0 ? (
                            stats.namespaces.map((ns, idx) => (
                              <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50">
                                <td className="py-3 px-4">
                                  <span className="text-sm text-gray-900 font-mono">{ns.name}</span>
                                </td>
                                <td className="py-3 px-4">
                                  <span className="text-sm text-gray-600">{ns.vectorCount.toLocaleString()}</span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={2} className="py-4 text-center text-sm text-gray-500">
                                No namespace data available
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* Delete Confirmation Modal */}
          {showDeleteModal && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
                <div className="p-6">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                      <HTGlyph name="warning" size={24} className="text-red-600 " />
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-gray-900">Delete Document</h2>
                      <p className="text-sm text-gray-500 mt-1">This action cannot be undone</p>
                    </div>
                  </div>
                  
                  {docToDelete && (
                    <div className="bg-gray-50 rounded-lg p-4 mb-6">
                      <p className="text-sm font-medium text-gray-900 mb-1">
                        {docToDelete.title || "Untitled Document"}
                      </p>
                      <p className="text-xs text-gray-500 font-mono">
                        {docToDelete.document_id || docToDelete.document_hash || docToDelete.id}
                      </p>
                    </div>
                  )}

                  <p className="text-gray-600 mb-6">
                    Are you sure you want to delete this document? All associated data, chunks, and vectors will be permanently removed from the knowledge base.
                  </p>

                  <div className="flex items-center gap-3 justify-end">
                    <button
                      onClick={handleDeleteCancel}
                      disabled={deletingDocId !== null}
                      className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleDeleteConfirm}
                      disabled={deletingDocId !== null}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {deletingDocId ? (
                        <>
                          <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                          Deleting...
                        </>
                      ) : (
                        <>
                          <HTGlyph name="delete" size={16} />
                          Delete
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
