import { claimRequest } from "./demoPropertyClaims";
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("token", "active");
  global.fetch = jest.fn();
});
test("uses only same-origin header authentication and unwraps response", async () => {
  fetch.mockResolvedValue({
    ok: true,
    json: async () => ({ success: true, data: { id: "receipt" } }),
  });
  await expect(
    claimRequest("", {
      token: "active",
      method: "POST",
      body: { relationship_type: "owner" },
    }),
  ).resolves.toEqual({ id: "receipt" });
  expect(fetch).toHaveBeenCalledWith(
    "/api/demo/property-claims",
    expect.objectContaining({
      credentials: "omit",
      cache: "no-store",
      headers: { Authorization: "active", "Content-Type": "application/json" },
      body: '{"relationship_type":"owner"}',
    }),
  );
});
test("does not issue request for a stale browser account", async () => {
  await expect(claimRequest("/review-queue", { token: "old" })).rejects.toThrow(
    /Log in/,
  );
  expect(fetch).not.toHaveBeenCalled();
});
test("does not deliver private response after browser account changes", async () => {
  fetch.mockResolvedValue({
    ok: true,
    json: async () => {
      localStorage.setItem("token", "new");
      return { success: true, data: { private: "secret" } };
    },
  });
  await expect(claimRequest("/private", { token: "active" })).rejects.toThrow(
    /Account changed/,
  );
});
test("does not expose server error body or evidence", async () => {
  const json = jest.fn();
  fetch.mockResolvedValue({ ok: false, status: 500, json });
  await expect(claimRequest("/private", { token: "active" })).rejects.toThrow(
    /could not be completed/,
  );
  expect(json).not.toHaveBeenCalled();
});
