import { fireEvent, render, screen } from '@testing-library/react';
import { getPropertyRecords, resolveApplianceQuestion, registerManufacturerManual } from '../../api/api';
import ManualAskAction from './ManualAskAction';
jest.mock('react-router-dom',()=>({Link:({to,children,...props})=><a href={to} {...props}>{children}</a>}),{virtual:true});
jest.mock('../../api/api',()=>({getPropertyRecords:jest.fn(),resolveApplianceQuestion:jest.fn(),registerManufacturerManual:jest.fn()}));
const question='How do I clean the detergent drawer of my washing machine?';
const result={status:'ready',question,itemId:2,itemVersion:1,name:'Utility washer',identity:{brand:'Bosch',model:'WAN28201GB'},source:{title:'Operating manual',manualUrl:'https://media3.bsh-group.com/Documents/9001441974_A.pdf',sourceUrl:'https://www.bosch-home.co.uk/en/product/WAN28201GB'},answer:{statements:[{heading:'Detergent drawer',quote:'1. Pull out the detergent drawer.\n2. Clean it with water.',page:34}],limitations:'Model-dependent alternatives are not inferred.'}};
beforeEach(()=>{jest.resetAllMocks();getPropertyRecords.mockResolvedValue([{property:{id:8},relationship:{permissionLevel:'manage'}}]);resolveApplianceQuestion.mockResolvedValue(result);});
test('automatically answers original appliance question without manufacturer/check/save controls',async()=>{
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}} />);
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 expect(resolveApplianceQuestion).toHaveBeenCalledWith(8,{question,itemId:2,itemSelection:'explicit'});
 expect(screen.queryByRole('button',{name:'Check Bosch for free'})).toBeNull();
 expect(registerManufacturerManual).not.toHaveBeenCalled();
});
test('genuine item clarification preserves exact original question and continues without retyping',async()=>{
 resolveApplianceQuestion.mockResolvedValueOnce({status:'choose_item',question,choices:[{id:2,name:'Utility washer',identity:{brand:'Bosch',model:'W100'}},{id:3,name:'Kitchen washer',identity:{brand:'Bosch',model:'W100'}}]});
 render(<ManualAskAction question={question} scope={{homeId:8}} userId={7} messageId={20}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Utility washer · Bosch · W100'}));
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 expect(resolveApplianceQuestion).toHaveBeenLastCalledWith(8,{question,chatHistoryId:20,itemId:2,itemSelection:'explicit'});
 expect(JSON.parse(sessionStorage.getItem('ht-manual-context:7:20'))).toEqual({homeId:8,itemId:2,itemSelection:'explicit'});
});
test('saving a reference remains a separate explicit decision after answer',async()=>{
 resolveApplianceQuestion.mockResolvedValue({...result,saveReference:{manualUrl:result.source.manualUrl,itemVersion:1}});
 registerManufacturerManual.mockResolvedValue({registered:true});
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}}/>);
 const keep=await screen.findByRole('button',{name:'Keep manual reference with this appliance'});
 expect(registerManufacturerManual).not.toHaveBeenCalled();fireEvent.click(keep);
 expect(await screen.findByText('Manual reference saved. The PDF remains with the manufacturer.')).toBeVisible();
 expect(registerManufacturerManual).toHaveBeenCalledWith(8,2,{confirmed:true,manualUrl:result.source.manualUrl,itemVersion:1});
});
test('private source citation opens existing Vault manual and needs no external action',async()=>{
 resolveApplianceQuestion.mockResolvedValue({...result,source:{title:'Saved manual',documentId:4}});
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}}/>);
 expect(await screen.findByRole('link',{name:'Open saved manual'})).toHaveAttribute('href','/documents?preview=4');
 expect(registerManufacturerManual).not.toHaveBeenCalled();
});
test('source absence and unsupported answer stay honest',async()=>{
 resolveApplianceQuestion.mockResolvedValue({status:'unsupported',question,notice:'No verified answer',answer:{statements:[],limitations:'No supporting section was found.'}});
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}}/>);
 expect(await screen.findByText('No supporting section was found.')).toBeVisible();
 expect(screen.queryByText(/From the operating instructions/)).toBeNull();
});
test('account/scope changes discard a late response and reauthorise',async()=>{
 let finish;resolveApplianceQuestion.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const view=render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}} userId={7}/>);
 await screen.findByRole('status');
 await new Promise(resolve=>setTimeout(resolve,0));
 resolveApplianceQuestion.mockResolvedValueOnce({status:'unsupported',answer:{statements:[],limitations:'New account has no verified answer.'}});
 view.rerender(<ManualAskAction question={question} scope={{homeId:8,itemId:2}} userId={9}/>);
 expect(await screen.findByText('New account has no verified answer.')).toBeVisible();finish(result);
 expect(screen.queryByText(/1. Pull out the detergent drawer/)).toBeNull();
 expect(resolveApplianceQuestion).toHaveBeenCalledTimes(2);
});
test('failed lookup retries the same original task without saving or retyping',async()=>{
 resolveApplianceQuestion.mockRejectedValueOnce(Error('offline'));
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Try again'}));
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 expect(resolveApplianceQuestion).toHaveBeenLastCalledWith(8,{question,itemId:2,itemSelection:'explicit'});
 expect(registerManufacturerManual).not.toHaveBeenCalled();
});

test('enabled specialist fallback requires scoped explicit consent and retries the same request key',async()=>{
 Object.defineProperty(global,'crypto',{configurable:true,value:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'}});
 resolveApplianceQuestion.mockResolvedValueOnce({...result,status:'needs_search_confirmation',answer:null});
 resolveApplianceQuestion.mockRejectedValueOnce(Error('interrupted'));
 resolveApplianceQuestion.mockResolvedValueOnce(result);
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}}/>);
 const confirm=await screen.findByRole('button',{name:'Search official sources for Bosch WAN28201GB'});
 expect(resolveApplianceQuestion).toHaveBeenCalledTimes(1);
 fireEvent.click(confirm);
 fireEvent.click(await screen.findByRole('button',{name:'Try again'}));
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 const expected={question,itemId:2,itemSelection:'explicit',searchConfirmation:{confirmed:true,itemVersion:1,requestKey:'11111111-1111-4111-8111-111111111111'}};
 expect(resolveApplianceQuestion).toHaveBeenNthCalledWith(2,8,expected);
 expect(resolveApplianceQuestion).toHaveBeenNthCalledWith(3,8,expected);
});

test('server-resolved sole appliance persists scope for subsequent questions and history',async()=>{
 render(<ManualAskAction question={question} scope={{homeId:8}} userId={7} messageId={30}/>);
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 expect(JSON.parse(sessionStorage.getItem('ht-manual-context:7:selected'))).toEqual({homeId:8});
 expect(JSON.parse(sessionStorage.getItem('ht-manual-context:7:30'))).toEqual({homeId:8,itemId:2,itemSelection:'explicit'});
 expect(resolveApplianceQuestion).toHaveBeenCalledTimes(1);
});

test('replayed action scope retains clarified item without browser storage',async()=>{
 const {manualScopeFor}=require('./manualAskContext');
 sessionStorage.clear();
 const actions=[{actionId:'find_appliance_manual',homeId:8,itemId:2}];
 render(<ManualAskAction question={question} userId={7} messageId={20} scope={manualScopeFor(actions,null)}/>);
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 expect(resolveApplianceQuestion).toHaveBeenCalledWith(8,{question,chatHistoryId:20,itemId:2,itemSelection:'explicit'});
 expect(manualScopeFor([{actionId:'find_appliance_manual',homeId:8}],{homeId:8,itemId:2}).itemId).toBe(2);
 expect(manualScopeFor([{actionId:'find_appliance_manual',homeId:9}],{homeId:8,itemId:2}).itemId).toBeUndefined();
});

test('conflicting stale conversation offers reload instead of retrying its obsolete selection',async()=>{
 resolveApplianceQuestion.mockRejectedValue({response:{status:409,data:{code:'APPLIANCE_CONVERSATION_CONFLICT',message:'Another tab selected a different appliance. Refresh to continue.'}}});
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}} messageId={20}/>);
 expect(await screen.findByRole('button',{name:'Reload conversation'})).toBeVisible();
 expect(screen.queryByRole('button',{name:'Try again'})).toBeNull();
});

test('other evidence conflicts retain retry behavior',async()=>{
 resolveApplianceQuestion.mockRejectedValue({response:{status:409,data:{message:'The appliance conversation changed. Reload it before continuing.',code:'SOURCE_CHANGED'}}});
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2}} messageId={20}/>);
 expect(await screen.findByRole('button',{name:'Try again'})).toBeVisible();
 expect(screen.queryByRole('button',{name:'Reload conversation'})).toBeNull();
});

test('parent echo of the clarified scope preserves the verified answer', async () => {
 resolveApplianceQuestion.mockResolvedValueOnce({status:'choose_item',question,choices:[{id:2,name:'Utility washer',identity:{brand:'Bosch',model:'W100'}}]});
 const view=render(<ManualAskAction question={question} userId={7} messageId={30} scope={{homeId:8}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Utility washer · Bosch · W100'}));
 expect(await screen.findByText(/1. Pull out the detergent drawer/)).toBeVisible();
 // AskAI reads the persisted resolved item on a later parent render.
 view.rerender(<ManualAskAction question={question} userId={7} messageId={30} scope={{homeId:8,itemId:2}}/>);
 expect(screen.getByText(/1. Pull out the detergent drawer/)).toBeVisible();
 expect(screen.queryByText(/Checking your appliance/)).toBeNull();
 expect(resolveApplianceQuestion).toHaveBeenCalledTimes(2);
});

test('remembered fallback stays a context hint until a genuine picker choice', async () => {
 resolveApplianceQuestion.mockResolvedValueOnce({status:'choose_item',question,choices:[{id:3,name:'Kitchen washer',identity:{brand:'Bosch',model:'W100'}}]});
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2,itemSelection:'context'}} userId={7} messageId={40}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Kitchen washer · Bosch · W100'}));
 await screen.findByText(/1. Pull out the detergent drawer/);
 expect(resolveApplianceQuestion.mock.calls[0][1]).toMatchObject({itemId:2,itemSelection:'context'});
 expect(resolveApplianceQuestion.mock.calls[1][1]).toMatchObject({itemId:3,itemSelection:'explicit'});
});
test('a resolved persisted turn replays its locked selection explicitly',async()=>{
 render(<ManualAskAction question={question} scope={{homeId:8,itemId:2,itemSelection:'context',selection:'resolved'}}/>);
 await screen.findByText(/1. Pull out the detergent drawer/);
 expect(resolveApplianceQuestion.mock.calls[0][1]).toMatchObject({itemId:2,itemSelection:'explicit'});
});
