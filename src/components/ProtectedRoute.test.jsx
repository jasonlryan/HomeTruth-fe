import { render, screen } from "@testing-library/react";
import ProtectedRoute from "./ProtectedRoute";
let mockLocation = {
  pathname: "/handover",
  search: "?propertyId=1001&statementId=repair",
};
let mockUser = null;
jest.mock("react-router-dom", () => ({
  useLocation: () => mockLocation,
  Navigate: ({ to }) => <output>{to}</output>,
  Outlet: () => null,
}));
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, loading: false }),
}));
beforeEach(() => {
  mockUser = null;
  mockLocation = {
    pathname: "/handover",
    search: "?propertyId=1001&statementId=repair",
  };
});
test("handover sign-in resumes the same home and statement scope", () => {
  render(<ProtectedRoute />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "/login?" +
      new URLSearchParams({
        redirect: "/handover?propertyId=1001&statementId=repair",
      }),
  );
});
test("authenticated handover renders without changing recipient identity", () => {
  mockUser = { id: 1002 };
  render(
    <ProtectedRoute>
      <p>Receipt</p>
    </ProtectedRoute>,
  );
  expect(screen.getByText("Receipt")).toBeVisible();
});


test("direct partner entry resumes the partner workspace after sign-in", () => {
  mockLocation = { pathname: "/partner-programmes", search: "?review=1" };
  render(<ProtectedRoute />);
  expect(screen.getByRole("status")).toHaveTextContent("/login?" + new URLSearchParams({ redirect: "/partner-programmes?review=1" }));
});

test("ordinary signed-out routes keep their existing login destination", () => {
  mockLocation = { pathname: "/dashboard", search: "" };
  render(<ProtectedRoute />);
  expect(screen.getByRole("status")).toHaveTextContent("/login");
});
