import { manualScopeFor, manualScopeForRequest, rememberManualContext } from './manualAskContext';

const action = (id, scope = {}) => ({role:'assistant',id,chatHistoryId:id,
  actions:[{actionId:'find_appliance_manual',homeId:8,...scope}]});
beforeEach(() => sessionStorage.clear());

test('a continuing conversation ignores the appliance selected in another conversation', () => {
  rememberManualContext(7,{homeId:8,itemId:2});
  expect(manualScopeForRequest(7,'other',[],8)).toEqual({homeId:8,itemId:null});
  expect(manualScopeForRequest(7,'other',[action(20)],8)).toEqual({homeId:8,itemId:undefined});
});
test('noun-free follow-up reuses only the current conversation latest clarification', () => {
  rememberManualContext(7,{homeId:8,itemId:2},20);
  rememberManualContext(7,{homeId:8,itemId:3},21);
  rememberManualContext(7,{homeId:8,itemId:99});
  expect(manualScopeForRequest(7,'first',[action(20)],8).itemId).toBe(2);
  expect(manualScopeForRequest(7,'second',[action(21)],8).itemId).toBe(3);
  expect(manualScopeForRequest(7,'second',[action(20),action(21)],8).itemId).toBe(3);
});
test('reloaded conversation uses its persisted action and respects explicit home changes', () => {
  expect(manualScopeForRequest(7,'first',[action(20,{itemId:2})],8)).toEqual({homeId:8,itemId:2});
  expect(manualScopeForRequest(7,'first',[action(20,{itemId:2})],9)).toEqual({homeId:9,itemId:null});
});
test('a genuinely new equipment entry keeps its selection, cleared new sessions do not', () => {
  rememberManualContext(7,{homeId:8,itemId:2});
  expect(manualScopeForRequest(7,null,[],8)).toEqual({homeId:8,itemId:2});
  rememberManualContext(7,null);
  expect(manualScopeForRequest(7,null,[],8)).toEqual({homeId:8,itemId:null});
});
test('per-message clarification remains isolated by account', () => {
  rememberManualContext(7,{homeId:8,itemId:2},20);
  expect(manualScopeForRequest(9,'first',[action(20)],8).itemId).toBeUndefined();
});

test('per-message picker clarification wins over its initial remembered hint, while server locks win on replay', () => {
 const picked = {homeId:8,itemId:3,itemSelection:'explicit'};
 expect(manualScopeFor(action(20,{itemId:2,itemSelection:'context'}).actions,picked).itemId).toBe(3);
 expect(manualScopeFor(action(20,{itemId:2,itemSelection:'context',selection:'resolved'}).actions,picked).itemId).toBe(2);
});
