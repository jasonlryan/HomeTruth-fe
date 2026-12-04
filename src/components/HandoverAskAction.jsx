import { Link } from "react-router-dom";

export const handoverAction = (actions) =>
  actions?.find((action) => action?.actionId === "review_home_handover");

export default function HandoverAskAction({ action, fallbackPropertyId }) {
  const propertyId = Number(action.propertyId || fallbackPropertyId);
  if (!Number.isSafeInteger(propertyId) || propertyId <= 0) return null;
  const params = new URLSearchParams({ propertyId });
  if (action.statementId) params.set("statementId", action.statementId);
  if (action.recipientUserId)
    params.set("recipientUserId", action.recipientUserId);
  if (action.requireStatementSelection) {
    params.set("chooseStatement", "1");
    params.set("statementIds", (action.statementIds || []).join(","));
  }
  return (
    <Link className="ht-workspace-link" to={`/handover?${params}`}>
      Review selected home handover
    </Link>
  );
}
