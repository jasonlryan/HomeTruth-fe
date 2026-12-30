import { getPropertyContextFromLocation as context } from "./askPropertyContext";

test("navigation state takes precedence over query parameters and invalid homes clear scope", () => {
  const search = "?propertyId=10&propertyLabel=Home";
  expect(context({ search })).toEqual({ id: 10, label: "Home" });
  expect(context({ search, state: { propertyId: 7, propertyLabel: "Flat" } })).toEqual({ id: 7, label: "Flat" });
  expect(context({ search, state: { propertyId: 0 } })).toBeNull();
  expect(context({})).toBeNull();
});
