export const getErrorMessage = (error, defaultMessage = "An error occurred. Please try again.") => {
  // If error is a string, return it directly
  if (typeof error === 'string') {
    return error;
  }

  // Helper to extract error message from HTML
  const extractFromHTML = (htmlString) => {
    if (!htmlString || typeof htmlString !== 'string') return null;

    // Check if it's HTML
    if (!htmlString.includes('<') || !htmlString.includes('>')) {
      return null;
    }

    // Try to extract from <pre> tags (common error format)
    const preMatch = htmlString.match(/<pre[^>]*>(.*?)<\/pre>/is);
    if (preMatch) {
      let errorText = preMatch[1];
      // First, replace <br> tags with spaces (not newlines) to keep error message on one line
      errorText = errorText.replace(/<br\s*\/?>/gi, ' ');
      // Remove other HTML tags
      errorText = errorText.replace(/<[^>]+>/g, '');
      // Decode HTML entities
      errorText = errorText.replace(/&nbsp;/g, ' ');
      errorText = errorText.replace(/&lt;/g, '<');
      errorText = errorText.replace(/&gt;/g, '>');
      errorText = errorText.replace(/&amp;/g, '&');
      errorText = errorText.replace(/&quot;/g, '"');
      // Clean up multiple spaces
      errorText = errorText.replace(/\s+/g, ' ').trim();

      // Extract the first error line (before stack trace which starts with "at")
      if (errorText.includes('Error:')) {
        // Extract just the error message part (before "at" which indicates stack trace)
        const errorMatch = errorText.match(/Error:\s*(.+?)(?:\s+at\s|$)/i);
        if (errorMatch) {
          return errorMatch[1].trim();
        }
        // Or just take everything after "Error:" up to the first "at" or end
        const simpleMatch = errorText.match(/Error:\s*(.+?)(?:\s+at\s|$)/i);
        if (simpleMatch) {
          return simpleMatch[1].trim();
        }
        // Fallback: just take everything after "Error:" and before "at"
        const errorPart = errorText.match(/Error:\s*(.+)/i);
        if (errorPart) {
          return errorPart[1].split(/\s+at\s+/i)[0].trim();
        }
      }
      // If no "Error:" prefix, return first meaningful line
      return errorText.split('\n')[0]?.trim() || errorText;
    }

    // Try to extract from <body> or just find "Error:" pattern
    const errorMatch = htmlString.match(/Error:\s*([^<]+)/i);
    if (errorMatch) {
      return errorMatch[1].trim();
    }

    return null;
  };

  // Try to extract error message from various possible locations
  const errorData = error?.response?.data;

  if (errorData) {
    // Try different possible error message fields
    if (errorData.message) {
      return errorData.message;
    }
    if (errorData.error) {
      const errorMsg = typeof errorData.error === 'string' ? errorData.error : JSON.stringify(errorData.error);
      // Check if it's HTML
      const htmlExtracted = extractFromHTML(errorMsg);
      if (htmlExtracted) return htmlExtracted;
      return errorMsg;
    }
    if (errorData.detail) {
      return errorData.detail;
    }
    if (errorData.msg) {
      return errorData.msg;
    }
    // If errorData is a string, check if it's HTML
    if (typeof errorData === 'string') {
      const htmlExtracted = extractFromHTML(errorData);
      if (htmlExtracted) return htmlExtracted;
      return errorData;
    }
  }

  // Check for status code and provide helpful messages
  const status = error?.response?.status;
  if (status === 500) {
    // Try to extract actual error message from HTML response
    if (errorData) {
      const htmlExtracted = extractFromHTML(typeof errorData === 'string' ? errorData : JSON.stringify(errorData));
      if (htmlExtracted) {
        return htmlExtracted;
      }
    }
    return "Server error: The server encountered an unexpected error. Please try again later or contact support if the issue persists.";
  }
  if (status === 404) {
    return "Resource not found. Please check your request and try again.";
  }
  if (status === 403) {
    return "Access denied. You don't have permission to perform this action.";
  }
  if (status === 401) {
    return "Authentication required. Please log in again.";
  }
  if (status === 400) {
    return error?.response?.statusText || "Bad request. Please check your input and try again.";
  }

  // Try statusText
  if (error?.response?.statusText) {
    return `${error.response.statusText}${status ? ` (${status})` : ''}`;
  }

  // Fall back to error.message
  if (error?.message) {
    // Don't show generic axios error messages, show default instead
    if (error.message.includes('Request failed') || error.message.includes('Network Error')) {
      return defaultMessage;
    }
    return error.message;
  }

  // Final fallback
  return defaultMessage;
};
