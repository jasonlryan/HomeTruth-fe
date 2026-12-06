import { act, fireEvent, render, screen } from "@testing-library/react";
import DemoAddressLookup, { AddressLookupForm, lookupDemoAddresses } from "./DemoAddressLookup";
import { localAddressLookupEnabled } from "../utils/demoEntry";
jest.mock("../utils/demoEntry", () => ({ localAddressLookupEnabled: jest.fn() }));
jest.mock("react-router-dom", () => ({ Navigate: ({ to }) => <p>Redirect {to}</p> }));
const flat = { id: "flat-1", address: "Flat 1, 12 Regency Square", postcode: "BN1 2FG" };
const response = (matches, truncated = false) => ({ ok: true, json: async () => ({ matches, truncated }) });
const search = (value) => {
  fireEvent.change(screen.getByLabelText("Postcode or address"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Find address" }));
};
beforeEach(() => { global.fetch = jest.fn(); });
afterEach(() => { jest.restoreAllMocks(); });
test("postcode ambiguity preserves flats and selecting one has no network or storage side effect", async () => {
  fetch.mockResolvedValue(response([flat, { ...flat, id: "flat-2", address: "Flat 2, 12 Regency Square" }]));
  const storage = jest.spyOn(Storage.prototype, "setItem");
  render(<AddressLookupForm />); search("BN1 2FG");
  expect(await screen.findByText(/2 matching demo/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Flat 2/ }));
  expect(screen.getByText(/Selected for this lookup: Flat 2/)).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith("/api/demo/address-lookup?q=BN1%202FG", expect.objectContaining({ method: "GET", credentials: "omit" }));
  expect(storage).not.toHaveBeenCalled();
});
test("exact address, no-match, truncation and retryable failure states", async () => {
  fetch.mockResolvedValueOnce(response([flat])).mockResolvedValueOnce(response([]))
    .mockResolvedValueOnce(response([flat], true)).mockResolvedValueOnce({ ok: false });
  render(<AddressLookupForm />); search("Flat 1, 12 Regency Square");
  expect(await screen.findByText(/One matching demo/)).toBeInTheDocument();
  search("Flat 99"); expect(await screen.findByText(/No matching demo/)).toBeInTheDocument();
  search("Regency"); expect(await screen.findByText(/More addresses match/)).toBeInTheDocument();
  search("BN1"); expect(await screen.findByRole("alert")).toHaveTextContent(/unavailable/);
  expect(screen.getByRole("button", { name: "Find address" })).toBeEnabled();
});
test("changing the query cancels old results even when a server ignores abort", async () => {
  let finish;
  fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(<AddressLookupForm />); search("BN1");
  fireEvent.change(screen.getByLabelText("Postcode or address"), { target: { value: "Flat 99" } });
  await act(async () => { finish(response([flat])); });
  expect(screen.queryByText(/One matching/)).not.toBeInTheDocument();
});
test("rejects malformed responses and blocks empty queries", async () => {
  fetch.mockResolvedValue({ ok: true, json: async () => ({ matches: [{}], truncated: false }) });
  await expect(lookupDemoAddresses("xx")).rejects.toThrow(/unexpected response/);
  fetch.mockClear(); render(<AddressLookupForm />);
  fireEvent.click(screen.getByRole("button", { name: "Find address" }));
  expect(screen.getByRole("alert")).toHaveTextContent(/at least three/);
  expect(fetch).not.toHaveBeenCalled();
});
test("a single exact match resolves without a candidate selection button", async () => {
  fetch.mockResolvedValue(response([flat]));
  render(<AddressLookupForm />); search("Flat 1");
  expect(await screen.findByText(/Selected for this lookup: Flat 1/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Flat 1/ })).not.toBeInTheDocument();
});

test("disabled demo gate redirects before mounting or fetching the lookup", () => {
  localAddressLookupEnabled.mockReturnValue(false);
  render(<DemoAddressLookup />);
  expect(screen.getByText("Redirect /login")).toBeInTheDocument();
  expect(screen.queryByLabelText("Postcode or address")).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});
test("enabled lookup gate renders the form without fetching before a search", () => {
  localAddressLookupEnabled.mockReturnValue(true);
  render(<DemoAddressLookup />);
  expect(screen.getByLabelText("Postcode or address")).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});

test('only the supported exact flat exposes Claim this home', async () => {
 fetch.mockResolvedValueOnce(response([{id:'demo-brighton:456',address:'114, Flat 2 North Street, Brighton',postcode:'BN1 02MQ'}])).mockResolvedValueOnce(response([flat]));
 render(<AddressLookupForm />); search('North Street');
 expect(await screen.findByRole('link',{name:'Claim this home'})).toHaveAttribute('href','/demo/property-claim?selection=demo-brighton%3A456');
 search('Regency'); await screen.findByText(/Selected for this lookup: Flat 1/);
 expect(screen.queryByRole('link',{name:'Claim this home'})).not.toBeInTheDocument();
});
