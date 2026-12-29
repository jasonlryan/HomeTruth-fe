import { render } from "@testing-library/react";
import { formatDate, LoadingSkeleton } from "./AdminDisplay";

test("Admin dates and loading placeholders keep their display contracts", () => {
  expect(formatDate(null)).toBe("—");
  expect(formatDate(new Date(2026, 11, 29))).toBe("29 Dec 2026");
  const { container } = render(<LoadingSkeleton className="h-10" />);
  expect(container.firstChild.classList.contains("animate-pulse")).toBe(true);
  expect(container.firstChild.classList.contains("h-10")).toBe(true);
});
