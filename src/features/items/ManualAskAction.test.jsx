import { fireEvent, render, screen } from "@testing-library/react";
import { checkManufacturerManual, getHomeItem, getHomeItems, getPropertyRecords, registerManufacturerManual } from "../../api/api";
import ManualAskAction from "./ManualAskAction";

jest.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });

jest.mock("../../api/api", () => ({
  checkManufacturerManual: jest.fn(),
  getHomeItem: jest.fn(),
  getHomeItems: jest.fn(),
  getPropertyRecords: jest.fn(),
  keepVaultManual: jest.fn(),
  registerManufacturerManual: jest.fn(),
}));

const item = { id: 2, version: 4, record: { name: "Utility washer", identity: { brand: "Bosch", model: "WAN28201GB" } } };
const link = {
  brand: "Bosch", model: "WAN28201GB",
  sourceUrl: "https://www.bosch-home.co.uk/en/product/WAN28201GB",
  manualUrl: "https://media3.bsh-group.com/Documents/9001441974_A.pdf",
};

function renderAction() {
  render(<ManualAskAction scope={{ homeId: 8, itemId: 2 }} />);
}

beforeEach(() => {
  jest.resetAllMocks();
  getHomeItem.mockResolvedValue(item);
  getPropertyRecords.mockResolvedValue([{ property: { id: 8 }, relationship: { permissionLevel: "manage" } }]);
});

test("opens a Vault match before considering a manufacturer link", async () => {
  getHomeItem.mockResolvedValue({ ...item, vaultManual: { documentId: 7 }, manufacturerManualLink: link });
  renderAction();
  expect(await screen.findByRole("link", { name: "Open Vault copy" })).toHaveAttribute("href", "/documents?preview=7");
  expect(screen.queryByRole("button", { name: "Check Bosch for free" })).toBeNull();
  expect(checkManufacturerManual).not.toHaveBeenCalled();
});

test("checks Bosch on request and registers the reviewed URL only on a separate click", async () => {
  checkManufacturerManual.mockResolvedValue({ registered: false, link });
  registerManufacturerManual.mockResolvedValue({ registered: true, link });
  renderAction();
  const check = await screen.findByRole("button", { name: "Check Bosch for free" });
  expect(checkManufacturerManual).not.toHaveBeenCalled();

  fireEvent.click(check);
  expect(await screen.findByRole("link", { name: "Open manufacturer PDF" })).toHaveAttribute("href", link.manualUrl);
  expect(screen.getByRole("link", { name: "Open Bosch model page" })).toHaveAttribute("href", link.sourceUrl);
  expect(checkManufacturerManual).toHaveBeenCalledWith(8, 2);
  expect(registerManufacturerManual).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Register manual link" }));
  expect(await screen.findByText("Manufacturer link saved with this appliance.")).toBeVisible();
  expect(registerManufacturerManual).toHaveBeenCalledWith(8, 2, { confirmed: true, itemVersion: 4, manualUrl: link.manualUrl });
  expect(screen.queryByRole("button", { name: "Register manual link" })).toBeNull();
});

test("reopens a registered manufacturer link through the item record without checking Bosch again", async () => {
  getHomeItem.mockResolvedValue({ ...item, manufacturerManualLink: link });
  renderAction();
  expect(await screen.findByRole("link", { name: "Open manufacturer PDF" })).toHaveAttribute("href", link.manualUrl);
  expect(screen.queryByRole("button", { name: "Check Bosch for free" })).toBeNull();
  expect(checkManufacturerManual).not.toHaveBeenCalled();
  expect(registerManufacturerManual).not.toHaveBeenCalled();
});

test("hides an untrusted or mismatched manufacturer result", async () => {
  checkManufacturerManual.mockResolvedValue({ registered: false, link: { ...link, manualUrl: "https://example.com/manual.pdf" } });
  renderAction();
  fireEvent.click(await screen.findByRole("button", { name: "Check Bosch for free" }));
  expect(await screen.findByText("I couldn’t find an official Bosch manual link for this exact model.")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Open manufacturer PDF" })).toBeNull();
});


test("continues the same Ask result after choosing between two washers", async () => {
  getHomeItems.mockResolvedValue([
    { ...item, record: { ...item.record, category: "appliance", name: "Kitchen washer", room: "Kitchen" } },
    { ...item, id: 3, record: { ...item.record, category: "appliance", name: "Utility washer", room: "Utility" } },
  ]);
  getHomeItem.mockResolvedValue({ ...item, id: 3, manufacturerManualLink: link });
  render(<ManualAskAction scope={{ homeId: 8 }} userId={7} messageId={20} />);
  fireEvent.click(await screen.findByRole("button", { name: /Utility washer · Utility/ }));
  expect(await screen.findByRole("link", { name: "Open manufacturer PDF" })).toHaveAttribute("href", link.manualUrl);
  expect(getHomeItem).toHaveBeenCalledWith(8, 3);
  expect(checkManufacturerManual).not.toHaveBeenCalled();
  expect(registerManufacturerManual).not.toHaveBeenCalled();
  expect(JSON.parse(sessionStorage.getItem("ht-manual-context:7:20"))).toEqual({ homeId: 8, itemId: 3 });
});

test("uses the sole authorised home and washer without another picker", async () => {
  getHomeItems.mockResolvedValue([{ ...item, record: { ...item.record, category: "appliance" } }]);
  getHomeItem.mockResolvedValue({ ...item, vaultManual: { documentId: 7 } });
  render(<ManualAskAction question="Find my washing machine manual" />);
  expect(await screen.findByRole("link", { name: "Open Vault copy" })).toHaveAttribute("href", "/documents?preview=7");
  expect(getHomeItems).toHaveBeenCalledWith(8);
  expect(screen.queryByRole("button", { name: /Utility washer/ })).toBeNull();
});

test("keeps identical models separate and shows an unknown identity honestly", async () => {
  getHomeItems.mockResolvedValue([
    { ...item, record: { ...item.record, category: "appliance", room: "Kitchen" } },
    { ...item, id: 3, record: { ...item.record, category: "appliance", room: "Utility" } },
    { ...item, id: 4, record: { name: "Unknown washing machine", category: "appliance", identity: {} } },
  ]);
  getHomeItem.mockResolvedValue({ ...item, record: { name: "Unknown washing machine", identity: {} } });
  render(<ManualAskAction scope={{ homeId: 8 }} />);
  expect(await screen.findByRole("button", { name: /Kitchen · Bosch · WAN28201GB/ })).toBeVisible();
  expect(screen.getByRole("button", { name: /Utility · Bosch · WAN28201GB/ })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Unknown washing machine · Model unknown/ }));
  expect(await screen.findByText(/Open the appliance record to check its make and model/)).toBeVisible();
  expect(checkManufacturerManual).not.toHaveBeenCalled();
});

test("does not offer Bosch coverage for another manufacturer", async () => {
  getHomeItem.mockResolvedValue({ ...item, record: { ...item.record, identity: { brand: "Other", model: "W100" } } });
  renderAction();
  expect(await screen.findByText(/Open the appliance record to check its make and model/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Check Bosch for free" })).toBeNull();
});


test.each(["Find my oven manual", "Find my manual"])("requires appliance choice for %s rather than silently choosing a washer", async question => {
  getHomeItems.mockResolvedValue([{ ...item, record: { ...item.record, category: "appliance" } }]);
  render(<ManualAskAction question={question} scope={{ homeId: 8 }} />);
  expect(await screen.findByRole("button", { name: /Utility washer/ })).toBeVisible();
  expect(getHomeItem).not.toHaveBeenCalled();
  expect(checkManufacturerManual).not.toHaveBeenCalled();
});

test('scope/account change discards prior resolution and ignores its late fetch', async () => {
  let finish;
  getHomeItem.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<ManualAskAction scope={{ homeId: 8, itemId: 2 }} userId={7} />);
  getPropertyRecords.mockResolvedValue([{ property: { id: 9 }, relationship: { permissionLevel: 'manage' } }]);
  getHomeItems.mockResolvedValue([{ ...item, id: 5, record: { ...item.record, category: 'appliance' } }]);
  view.rerender(<ManualAskAction scope={{ homeId: 9 }} userId={8} question="Find my manual" />);
  expect(await screen.findByRole('button', { name: /Utility washer/ })).toBeVisible();
  finish({ ...item, vaultManual: { documentId: 77 } });
  await screen.findByRole('button', { name: /Utility washer/ });
  expect(screen.queryByRole('link', { name: 'Open Vault copy' })).toBeNull();
});

test('same item scope is reauthorised after account change', async () => {
  getHomeItem.mockResolvedValueOnce({ ...item, vaultManual: { documentId: 77 } });
  const view = render(<ManualAskAction scope={{ homeId: 8, itemId: 2 }} userId={7} />);
  expect(await screen.findByRole('link', { name: 'Open Vault copy' })).toBeVisible();
  getHomeItem.mockRejectedValueOnce(new Error('Not authorised'));
  view.rerender(<ManualAskAction scope={{ homeId: 8, itemId: 2 }} userId={8} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('I couldn’t check Vault.');
  expect(screen.queryByRole('link', { name: 'Open Vault copy' })).toBeNull();
  expect(getHomeItem).toHaveBeenCalledTimes(2);
});
