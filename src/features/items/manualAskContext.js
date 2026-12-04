import { isLocalDemoOrigin } from "../../utils/localDemo";

export const localManualAskEnabled =
  process.env.REACT_APP_LOCAL_APPLIANCE_FLOW === "true" && isLocalDemoOrigin();

export const isManualAction = actions => Array.isArray(actions) &&
  actions.some(action => action?.actionId === "find_appliance_manual");

const key = (userId, messageId) => `ht-manual-context:${userId}:${messageId || "selected"}`;

export function readManualContext(userId, messageId) {
  if (!userId) return null;
  try {
    return JSON.parse(sessionStorage.getItem(key(userId, messageId)));
  } catch {
    return null;
  }
}

export function rememberManualContext(userId, scope, messageId) {
  if (!userId) return;
  try {
    if (scope) sessionStorage.setItem(key(userId, messageId), JSON.stringify(scope));
    else sessionStorage.removeItem(key(userId, messageId));
  } catch {
    // The equipment links remain available if browser storage is disabled.
  }
}

export const appliancePath = (homeId, itemId) =>
  homeId ? `/appliances?home=${homeId}${itemId ? `&item=${itemId}` : ""}` : "/appliances";

export const savedExactManual = item => item?.evidence?.find(evidence =>
  evidence.role === "manual" && evidence.matchStatus === "user_confirmed" &&
  evidence.hasText && evidence.status === "ready" && evidence.exactModel
);

// Persisted scope wins after clarification; a home-only legacy action keeps a
// more specific same-home selection while the backend rechecks access.
export function manualScopeFor(actions, fallback) {
  const action=actions?.find(value=>value.actionId === 'find_appliance_manual' && value.homeId);
  if (!action) return fallback;
  const sameHome = String(action.homeId) === String(fallback?.homeId);
  return {
    ...(sameHome ? fallback : {}), ...action,
    ...(sameHome && fallback?.itemSelection === "explicit" && action.selection !== "resolved"
      ? {itemId: fallback.itemId, itemSelection: "explicit"} : {}),
  };
}

// Only the current conversation may supply an implicit follow-up item. The
// global selection is reserved for deliberate entry from the equipment view.
export function manualScopeForRequest(userId, conversationId, messages, propertyId) {
  let selected;
  if (conversationId) {
    const previous = [...messages].reverse().find(message =>
      message.role === "assistant" && isManualAction(message.actions));
    if (previous) {
      const messageId = previous.chatHistoryId || previous.id;
      selected = manualScopeFor(previous.actions,
        readManualContext(userId, messageId) || previous.manualScope);
    }
  } else {
    selected = readManualContext(userId);
  }
  const homeId = propertyId || selected?.homeId;
  return {
    homeId,
    itemId: String(homeId) === String(selected?.homeId) ? selected?.itemId : null,
  };
}
