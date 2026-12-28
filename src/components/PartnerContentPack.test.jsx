import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PartnerContentPack from "./PartnerContentPack";
const pack = {
  title: "Home care",
  introduction: "Optional suggestions",
  boundary: "Records stay private",
  sources: [{ key: "editorial", label: "HomeTruth", url: null }],
  documentPrompts: [
    {
      key: "policy",
      title: "Insurance policy",
      explanation: "Keep your policy",
      source: "editorial",
    },
  ],
  actionPrompts: [
    {
      key: "review",
      title: "Review a date",
      explanation: "Check your record",
      interpretation: "No date inferred",
    },
  ],
};
test("preview explains sources and does not offer record access before setup", () => {
  render(
    <MemoryRouter>
      <PartnerContentPack pack={pack} />
    </MemoryRouter>,
  );
  expect(screen.getByText("Insurance policy")).toBeInTheDocument();
  expect(screen.getByText(/product approval pending/)).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
test("completed setup links to existing homeowner workspace", () => {
  render(
    <MemoryRouter>
      <PartnerContentPack pack={pack} propertyId={42} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "/property-profile?propertyId=42",
  );
});

test('the enabled owner entry links to equipment using the authorised linked home, without typing item IDs',()=>{
 render(<MemoryRouter><PartnerContentPack pack={pack} propertyId={42} equipmentEnabled /></MemoryRouter>);
 expect(screen.getByRole('link',{name:'Open your devices and equipment'})).toHaveAttribute('href','/appliances?home=42');
});
