import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PropertyPurchases from './PropertyPurchases';
import { createPropertyPurchase, getPropertyPurchases, getUserDocuments, updatePropertyPurchase } from '../api/api';
jest.mock('react-router-dom', () => ({Link:({to,state,children,...props}) => <a href={to} data-state={JSON.stringify(state)} {...props}>{children}</a>}));
jest.mock('../api/api', () => ({createPropertyPurchase:jest.fn(),getPropertyPurchases:jest.fn(),getUserDocuments:jest.fn(),updatePropertyPurchase:jest.fn()}));
const purchase = {id:4,propertyId:8,label:'Garage behind the flat',version:1,reportedPurchase:{purchasedOn:'2026-12-10',buyerName:'Maya'},titleMetadata:{},evidence:{status:'missing'}};
beforeEach(() => {
 jest.clearAllMocks();
 global.crypto = {randomUUID:jest.fn(()=>'11111111-1111-4111-8111-111111111111')};
 getPropertyPurchases.mockResolvedValue([]);
 getUserDocuments.mockResolvedValue({data:{documents:[{id:55,name:'Garage purchase.pdf',property_link:{propertyId:8}},{id:56,name:'Another home.pdf',property_link:{propertyId:9}}]}});
 createPropertyPurchase.mockResolvedValue(purchase);
});
const view = (props={}) => render(<PropertyPurchases propertyId={8} userId={7} canWrite {...props}/>);
test('records a reported purchase without demanding title or paperwork and carries exact context into later upload', async () => {
 view(); fireEvent.click(await screen.findByRole('button',{name:'Record garage purchase'}));
 fireEvent.change(screen.getByLabelText('Garage name or description'),{target:{value:purchase.label}});
 fireEvent.change(screen.getByLabelText('Purchase date (optional)'),{target:{value:'2026-12-10'}});
 fireEvent.click(screen.getByRole('button',{name:'Save purchase'}));
 expect(await screen.findByRole('heading',{name:purchase.label})).toBeVisible();
 expect(createPropertyPurchase).toHaveBeenCalledWith(8,{label:purchase.label,purchasedOn:'2026-12-10',idempotencyKey:'11111111-1111-4111-8111-111111111111'});
 expect(screen.getByText('Purchase paperwork not linked yet.')).toBeVisible();
 expect(JSON.parse(screen.getByRole('link',{name:'Add purchase paperwork'}).dataset.state)).toEqual({sourcePropertyId:8,sourceUserId:7,purchaseId:4,purchaseVersion:1,purchaseLabel:purchase.label});
 expect(screen.getByRole('link',{name:'Ask about this home'})).toHaveAttribute('href','/ask-ai?propertyId=8');
});
test('late title and real Vault document attach to the existing purchase and source opens in Vault', async () => {
 getPropertyPurchases.mockResolvedValue([purchase]);
 const saved = {...purchase,version:2,titleMetadata:{titleNumber:'TEST-GARAGE-02'},evidence:{status:'available',documentId:55,documentName:'Garage purchase.pdf'}};
 updatePropertyPurchase.mockResolvedValue(saved); view();
 fireEvent.click(await screen.findByRole('button',{name:'Add title or link existing paperwork'}));
 fireEvent.change(screen.getByLabelText('Title number'),{target:{value:'TEST-GARAGE-02'}});
 await screen.findByRole('option',{name:'Garage purchase.pdf'});
 expect(screen.queryByRole('option',{name:'Another home.pdf'})).toBeNull();
 fireEvent.change(screen.getByLabelText('Purchase paperwork in Vault'),{target:{value:'55'}});
 fireEvent.click(screen.getByRole('button',{name:'Save title and paperwork'}));
 expect(await screen.findByRole('link',{name:'Open Garage purchase.pdf in Vault'})).toHaveAttribute('href','/documents?preview=55');
 expect(updatePropertyPurchase).toHaveBeenCalledWith(8,4,{version:1,titleNumber:'TEST-GARAGE-02',documentId:55});
 expect(createPropertyPurchase).not.toHaveBeenCalled();
});
test('an uncertain retry keeps its creation key and suppresses simultaneous duplicate submits', async () => {
 let reject;
 createPropertyPurchase.mockImplementationOnce(()=>new Promise((_,no)=>{reject=no;})); view();
 fireEvent.click(await screen.findByRole('button',{name:'Record garage purchase'}));
 fireEvent.change(screen.getByLabelText('Garage name or description'),{target:{value:purchase.label}});
 const button=screen.getByRole('button',{name:'Save purchase'});
 fireEvent.submit(button.closest('form')); fireEvent.submit(button.closest('form'));
 expect(createPropertyPurchase).toHaveBeenCalledTimes(1);
 await act(async()=>reject(new Error('network')));
 fireEvent.change(screen.getByLabelText('Garage name or description'),{target:{value:'Updated garage description'}});
 createPropertyPurchase.mockResolvedValueOnce({...purchase,label:'Updated garage description'});
 fireEvent.click(screen.getByRole('button',{name:'Save purchase'}));
 await screen.findByRole('heading',{name:'Updated garage description'});
 expect(createPropertyPurchase.mock.calls[0][1].idempotencyKey).toBe(createPropertyPurchase.mock.calls[1][1].idempotencyKey);
});
test('scope changes discard private purchase state and ignore late old-account reads', async () => {
 let finish;
 getPropertyPurchases.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const mounted=view();
 mounted.rerender(<PropertyPurchases propertyId={9} userId={10} canWrite={false}/>);
 await waitFor(()=>expect(getPropertyPurchases).toHaveBeenCalledWith(9));
 await act(async()=>finish([purchase]));
 expect(screen.queryByText(purchase.label)).toBeNull();
 expect(screen.queryByRole('button',{name:'Record garage purchase'})).toBeNull();
});

test('removing write permission on the same home removes an already-open form', async () => {
 const mounted=view(); fireEvent.click(await screen.findByRole('button',{name:'Record garage purchase'}));
 fireEvent.change(screen.getByLabelText('Garage name or description'),{target:{value:purchase.label}});
 mounted.rerender(<PropertyPurchases propertyId={8} userId={7} canWrite={false}/>);
 expect(screen.queryByRole('button',{name:'Save purchase'})).toBeNull();
 expect(screen.queryByRole('button',{name:'Record garage purchase'})).toBeNull();
 expect(createPropertyPurchase).not.toHaveBeenCalled();
});

test('a concurrent update requires a fresh version and preserves the entered title for review', async () => {
 getPropertyPurchases.mockResolvedValueOnce([purchase]).mockResolvedValueOnce([{...purchase,version:2}]);
 updatePropertyPurchase.mockRejectedValueOnce({response:{status:409}}).mockResolvedValueOnce({...purchase,version:3,titleMetadata:{titleNumber:'TEST-NEW'}});
 view(); fireEvent.click(await screen.findByRole('button',{name:'Add title or link existing paperwork'}));
 fireEvent.change(screen.getByLabelText('Title number'),{target:{value:'TEST-NEW'}});
 fireEvent.click(screen.getByRole('button',{name:'Save title and paperwork'}));
 fireEvent.click(await screen.findByRole('button',{name:'Load latest purchase'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'Save title and paperwork'})).toBeEnabled());
 expect(screen.getByLabelText('Title number')).toHaveValue('TEST-NEW');
 fireEvent.click(screen.getByRole('button',{name:'Save title and paperwork'}));
 await screen.findByText('Title number reported: TEST-NEW');
 expect(updatePropertyPurchase).toHaveBeenLastCalledWith(8,4,{version:2,titleNumber:'TEST-NEW'});
});

test('a completed earlier save is reread after a creation conflict instead of creating a second purchase', async () => {
 getPropertyPurchases.mockResolvedValueOnce([]).mockResolvedValueOnce([purchase]);
 createPropertyPurchase.mockRejectedValueOnce({response:{status:409}});
 view(); fireEvent.click(await screen.findByRole('button',{name:'Record garage purchase'}));
 fireEvent.change(screen.getByLabelText('Garage name or description'),{target:{value:'New wording after a lost response'}});
 fireEvent.click(screen.getByRole('button',{name:'Save purchase'}));
 expect(await screen.findByText(/An earlier save already recorded/)).toBeVisible();
 expect(screen.getByRole('heading',{name:purchase.label})).toBeVisible();
 expect(screen.queryByRole('button',{name:'Save purchase'})).toBeNull();
 expect(createPropertyPurchase).toHaveBeenCalledTimes(1);
});

test('processing paperwork retains its real Vault action without claiming the text is ready', async () => {
 getPropertyPurchases.mockResolvedValue([{...purchase,evidence:{status:'processing',documentId:55,documentName:'Garage purchase.pdf'}}]);
 view(); expect(await screen.findByText(/document text is still being processed/)).toBeVisible();
 expect(screen.getByRole('link',{name:'Open Garage purchase.pdf in Vault'})).toHaveAttribute('href','/documents?preview=55');
});
test('unavailable paperwork exposes neither a stale source name nor an active source link', async () => {
 getPropertyPurchases.mockResolvedValue([{...purchase,evidence:{status:'unavailable',documentId:55,documentName:'Private removed.pdf'}}]);
 view(); expect(await screen.findByText('Linked purchase paperwork is no longer available.')).toBeVisible();
 expect(screen.queryByText(/Private removed/)).toBeNull();
 expect(screen.queryByRole('link',{name:/Open.*in Vault/})).toBeNull();
});
