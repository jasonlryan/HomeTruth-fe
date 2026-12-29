import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function AnswerMarkdown({ children }) {
  return (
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
        code: ({ node, inline, className, children, ...props }) => (
          <code
            className={`${inline ? "px-1 py-0.5 rounded bg-gray-200" : ""} break-words`}
            {...props}
          >
            {children}
          </code>
        ),
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
