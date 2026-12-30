export const getPropertyContextFromLocation = (location) => {
  const params = new URLSearchParams(location.search || "");
  const rawPropertyId = location.state?.propertyId ?? params.get("propertyId");
  const propertyId = Number.parseInt(rawPropertyId, 10);

  if (!Number.isInteger(propertyId) || propertyId <= 0) return null;

  return {
    id: propertyId,
    label:
      location.state?.propertyLabel ||
      params.get("propertyLabel") ||
      `Property ${propertyId}`,
  };
};
