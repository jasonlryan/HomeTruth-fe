import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ItemWorkspace from './ItemWorkspace';
import * as api from '../../api/api';
jest.mock('./manualAskContext',()=>({...jest.requireActual('./manualAskContext'),localManualAskEnabled:true}));
jest.mock('../../api/api', () => ({
  getPropertyRecords: jest.fn(),
  resolveApplianceQuestion: jest.fn(),
  getHomeItems: jest.fn(),
  getHomeItem: jest.fn(),
  createHomeItem: jest.fn(),
  updateHomeItem: jest.fn(),
  getUserDocuments: jest.fn(),
  identifyHomeItem: jest.fn(),
  attachItemEvidence: jest.fn(),
  detachItemEvidence: jest.fn(),
  findItemManual: jest.fn(),
  getApplianceAgentResult: jest.fn().mockResolvedValue(null),
  saveAgentManual: jest.fn(),
  askItemAI: jest.fn(),
  uploadDocument: jest.fn(),
  getItemAnswers: jest.fn(),
  saveItemAnswer: jest.fn(),
  deleteItemAnswer: jest.fn(),
  getDocumentPreview: jest.fn()
}));
const record = {
  name: 'Kitchen washer',
  category: 'appliance',
  identity: {
    brand: 'Example',
    model: 'W100',
    method: 'manual'
  },
  purchase: {
    price: {
      amount: 500,
      currency: 'GBP',
      date: '2026-10-29',
      source: 'Receipt'
    }
  },
  warranty: {},
  values: {
    current: {
      amount: 250,
      currency: 'GBP',
      date: '2026-10-29',
      source: 'User estimate'
    },
    replacement: {
      amount: 600,
      currency: 'GBP',
      date: '2026-10-29',
      source: 'Quote'
    }
  },
  history: []
};
const item = {
  id: 7,
  propertyId: 42,
  version: 1,
  record,
  evidence: [{
    id: 9,
    documentId: 5,
    name: 'Washer manual',
    role: 'manual',
    matchStatus: 'user_confirmed',
    hasText: true
  }]
};
const show = (path = '/my-home/items', props = {}) => render(<MemoryRouter initialEntries={[path]}><ItemWorkspace homeId={42} homeLabel="Test home" canManage askGeneral={jest.fn()} rememberItem={jest.fn()} {...props} /></MemoryRouter>);
beforeEach(() => {
  Object.defineProperty(global, 'crypto', {
    value: {
      randomUUID: () => 'e99d6b94-a656-4591-b78f-cdeab470c315'
    },
    configurable: true
  });
  sessionStorage.clear();
  jest.clearAllMocks();
  api.getItemAnswers.mockResolvedValue([]);
  api.getHomeItems.mockResolvedValue([]);
  api.getHomeItem.mockResolvedValue(item);
  api.getUserDocuments.mockResolvedValue({
    data: {
      documents: []
    }
  });
});
test('starts with identification sources, manual model entry is a fallback', async () => {
  show();
  fireEvent.click(await screen.findByRole('button', {
    name: 'Add an item'
  }));
  expect(screen.getByLabelText('Photograph the rating label')).toBeInTheDocument();
  expect(screen.queryByLabelText('Full model or variant')).not.toBeInTheDocument();
  expect(screen.getByRole('button', {
    name: 'QR or barcode'
  })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {
    name: 'I can’t identify it — enter what I know'
  }));
  fireEvent.change(screen.getByLabelText('Name for this item'), {
    target: {
      value: 'Boiler'
    }
  });
  api.createHomeItem.mockResolvedValue({
    id: 7
  });
  fireEvent.click(screen.getByRole('button', {
    name: 'Confirm and save item'
  }));
  await waitFor(() => expect(api.createHomeItem).toHaveBeenCalledWith(42, expect.objectContaining({
    record: expect.objectContaining({
      name: 'Boiler',
      identity: expect.objectContaining({
        method: 'manual'
      })
    })
  })));
});
test('selected receipt identification proposes a match before saving', async () => {
  api.identifyHomeItem.mockResolvedValue({
    candidates: [{
      name: 'Washer',
      brand: 'Example',
      model: 'W100',
      quote: 'Example W100',
      method: 'text'
    }]
  });
  show();
  fireEvent.click(await screen.findByRole('button', {
    name: 'Add an item'
  }));
  fireEvent.click(screen.getByRole('button', {
    name: 'Receipt, email or warranty text'
  }));
  fireEvent.change(screen.getByLabelText('Paste the relevant receipt, email or warranty text'), {
    target: {
      value: 'Example W100'
    }
  });
  fireEvent.click(screen.getByRole('button', {
    name: 'Find my item'
  }));
  fireEvent.click(await screen.findByRole('button', {
    name: 'Review and confirm this item'
  }));
  expect(screen.getByLabelText('Full model or variant')).toHaveValue('W100');
  expect(api.createHomeItem).not.toHaveBeenCalled();
});
test('shows distinct values and sends only explicitly selected evidence', async () => {
  api.askItemAI.mockResolvedValue({
    statements: [{
      answer: 'Use A',
      quote: 'programme A',
      sourceId: 9
    }]
  });
  show('/my-home/items?item=7&home=42');
  expect(await screen.findByText('Purchase price: GBP 500 · 2026-10-29 · Receipt')).toBeInTheDocument();
  expect(screen.getByText('Estimated current value: GBP 250 · 2026-10-29 · User estimate')).toBeInTheDocument();
  expect(screen.getByText('Replacement cost estimate: GBP 600 · 2026-10-29 · Quote')).toBeInTheDocument();
  expect(screen.getByRole('button', {
    name: 'Send question'
  })).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Washer manual'));
  fireEvent.change(screen.getByLabelText('Your question'), {
    target: {
      value: 'Which programme?'
    }
  });
  fireEvent.click(screen.getByRole('button', {
    name: 'Send question'
  }));
  await waitFor(() => expect(api.askItemAI).toHaveBeenCalledWith(42, 7, {
    question: 'Which programme?',
    evidenceIds: [9]
  }));
  expect(await screen.findByText('programme A')).toBeInTheDocument();
});
test('load failure does not masquerade as an empty working inventory', async () => {
  api.getHomeItems.mockRejectedValue(new Error('offline'));
  show();
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.queryByText('Your first item is a useful place to start.')).not.toBeInTheDocument();
});
test('read-only home access does not expose record-changing actions', async () => {
  show('/my-home/items?item=7&home=42', {
    canManage: false
  });
  await screen.findByRole('heading', {
    name: 'Kitchen washer'
  });
  expect(screen.queryByRole('button', {
    name: 'Edit item details'
  })).not.toBeInTheDocument();
  expect(screen.queryByText('Archive this item')).not.toBeInTheDocument();
});
test('a late inventory response after a home change does not show previous home items', async () => {
  let finish;
  api.getHomeItems.mockImplementationOnce(() => new Promise(resolve => {
    finish = resolve;
  })).mockResolvedValueOnce([]);
  const view = show();
  view.rerender(<MemoryRouter><ItemWorkspace homeId={43} homeLabel="Other home" canManage askGeneral={jest.fn()} /></MemoryRouter>);
  await screen.findByText('Your first item is a useful place to start.');
  finish([item]);
  await waitFor(() => expect(screen.queryByText('Kitchen washer')).not.toBeInTheDocument());
});
test('removing evidence clears an answer and its selected source', async () => {
  api.askItemAI.mockResolvedValue({
    statements: [{
      answer: 'Use A',
      quote: 'programme A',
      sourceId: 9
    }]
  });
  api.detachItemEvidence.mockResolvedValue({
    ...item,
    evidence: []
  });
  show('/my-home/items?item=7&home=42');
  await screen.findByRole('heading', {
    name: 'Kitchen washer'
  });
  fireEvent.click(screen.getByLabelText('Washer manual'));
  fireEvent.change(screen.getByLabelText('Your question'), {
    target: {
      value: 'Which programme?'
    }
  });
  fireEvent.click(screen.getByRole('button', {
    name: 'Send question'
  }));
  await screen.findByText('programme A');
  fireEvent.click(screen.getByRole('button', {
    name: 'Remove association'
  }));
  await waitFor(() => expect(screen.queryByText('programme A')).not.toBeInTheDocument());
  expect(screen.queryByRole('button', { name: 'Send question' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open manuals and related records' })).toHaveAttribute('href', '#item-manuals');
});
test('keeps a sourced answer and retrieves it after revisiting the item', async () => {
  api.askItemAI.mockResolvedValue({
    statements: [{
      answer: 'Use A',
      quote: 'programme A',
      sourceId: 9
    }],
    saveToken: 'signed-answer'
  });
  api.saveItemAnswer.mockResolvedValue({
    saved: true,
    id: 2
  });
  show('/my-home/items?item=7&home=42');
  await screen.findByRole('heading', {
    name: 'Kitchen washer'
  });
  fireEvent.click(screen.getByLabelText('Washer manual'));
  fireEvent.change(screen.getByLabelText('Your question'), {
    target: {
      value: 'Which programme?'
    }
  });
  fireEvent.click(screen.getByRole('button', {
    name: 'Send question'
  }));
  fireEvent.click(await screen.findByRole('button', {
    name: 'Save answer'
  }));
  await waitFor(() => expect(api.saveItemAnswer).toHaveBeenCalledWith(42, 7, 'signed-answer'));
  expect(await screen.findByText(/This answer is saved in your private item answers/)).toBeInTheDocument();
});
test('extracted receipt and warranty fields are proposed for confirmation', async () => {
  api.identifyHomeItem.mockResolvedValue({
    candidates: [{
      name: 'Washer',
      brand: 'Bosch',
      model: 'W100',
      quote: 'Bosch W100',
      method: 'text',
      purchase: {
        date: '2026-10-01',
        retailer: 'Test shop'
      },
      warranty: {
        endDate: '2028-10-01'
      }
    }]
  });
  show();
  fireEvent.click(await screen.findByRole('button', {
    name: 'Add an item'
  }));
  fireEvent.click(screen.getByRole('button', {
    name: 'Receipt, email or warranty text'
  }));
  fireEvent.change(screen.getByLabelText('Paste the relevant receipt, email or warranty text'), {
    target: {
      value: 'Bosch W100'
    }
  });
  fireEvent.click(screen.getByRole('button', {
    name: 'Find my item'
  }));
  fireEvent.click(await screen.findByRole('button', {
    name: 'Review and confirm this item'
  }));
  expect(screen.getByLabelText('Suggested retailer')).toHaveValue('Test shop');
  expect(screen.getByLabelText('Suggested warranty end')).toHaveValue('2028-10-01');
  expect(api.createHomeItem).not.toHaveBeenCalled();
});

test('confirmation keeps the explicitly selected source with the new item without re-uploading',async()=>{
 api.getUserDocuments.mockResolvedValue({data:{documents:[{id:5,name:'Selected manual',status:'ready'}]}});api.identifyHomeItem.mockResolvedValue({candidates:[{name:'Washer',brand:'Bosch',model:'W100',quote:'Bosch W100',method:'document'}]});api.createHomeItem.mockResolvedValue({id:7});api.attachItemEvidence.mockResolvedValue(item);show();
 fireEvent.click(await screen.findByRole('button',{name:'Add an item'}));fireEvent.click(screen.getByRole('button',{name:'A saved document'}));await screen.findByRole('option',{name:'Selected manual'});fireEvent.change(screen.getByRole('combobox',{name:'Choose your document'}),{target:{value:'5'}});fireEvent.click(screen.getByRole('button',{name:'Find my item'}));fireEvent.click(await screen.findByRole('button',{name:'Review and confirm this item'}));expect(screen.getByRole('checkbox',{name:'Keep the selected document with this item'})).toBeChecked();fireEvent.change(screen.getByRole('combobox',{name:'Selected document type'}),{target:{value:'manual'}});fireEvent.click(screen.getByRole('button',{name:'Confirm and save item'}));await waitFor(()=>expect(api.attachItemEvidence).toHaveBeenCalledWith(42,7,{documentId:5,role:'manual',matchStatus:'unreviewed'}));expect(api.uploadDocument).not.toHaveBeenCalled();
});

test('an interrupted create retains its idempotency key before the request is retried',async()=>{
 api.createHomeItem.mockRejectedValue(new Error('Connection lost'));show();fireEvent.click(await screen.findByRole('button',{name:'Add an item'}));fireEvent.click(screen.getByRole('button',{name:'I can’t identify it — enter what I know'}));fireEvent.change(screen.getByLabelText('Name for this item'),{target:{value:'Boiler'}});fireEvent.click(screen.getByRole('button',{name:'Confirm and save item'}));await screen.findByRole('alert');const stored=JSON.parse(sessionStorage.getItem('hometruth:item-draft:v1:signed-in:42:new'));expect(stored.requestKey).toBe('e99d6b94-a656-4591-b78f-cdeab470c315');expect(stored.draft.name).toBe('Boiler');
});

test('switching receipt intake to public search clears private input and ignores pending proposals', async () => {
  let resolve;
  api.identifyHomeItem.mockReturnValue(new Promise(done => { resolve = done; }));
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Add an item' }));
  fireEvent.click(screen.getByRole('button', { name: 'Receipt, email or warranty text' }));
  fireEvent.change(screen.getByLabelText('Paste the relevant receipt, email or warranty text'), { target: { value: 'Private receipt for account 123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Find my item' }));
  fireEvent.click(screen.getByRole('button', { name: 'Find online' }));
  expect(screen.getByLabelText('Product link or description')).toHaveValue('');
  await act(async () => resolve({ candidates: [{ name: 'Stale private proposal', brand: 'Example', model: 'W100' }] }));
  expect(screen.queryByText('Stale private proposal')).not.toBeInTheDocument();
  expect(api.identifyHomeItem).toHaveBeenCalledTimes(1);
});


test('legacy unsaved history remains recoverable without entering the removed replacement editor', async () => {
 const key = 'hometruth:item-draft:v1:signed-in:42:7';
 const draft = { mode: 'edit', editSection: 'history', version: 1, savedAt: Date.now(), draft: { ...record, history: [{ date: '2025-02-01', type: 'service', description: 'Unfinished previous-editor service', provider: 'Previous provider', nextDate: '2026-02-01' }] } };
 sessionStorage.setItem(key, JSON.stringify(draft));
 show('/appliances?item=7&home=42');
 expect(await screen.findByText(/The history editor has changed/)).toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Resume item setup' })).toBeDisabled();
 expect(screen.getByText(/Unfinished previous-editor service/)).toHaveTextContent('Previous provider');
 expect(screen.getByRole('button', { name: 'Record a visit' })).toBeInTheDocument();
 expect(JSON.parse(sessionStorage.getItem(key)).draft.history).toEqual(draft.draft.history);
 expect(api.updateHomeItem).not.toHaveBeenCalled();
});

for (const source of [{title:'Saved manual',documentId:9},{title:'Official manual',manualUrl:'https://example.com/manual.pdf',sourceUrl:'https://example.com/model'}]) {
 test(`item operating question uses shared resolver with ${source.title}`,async()=>{
  api.getHomeItem.mockResolvedValue({...item,evidence:[]});
  api.getPropertyRecords.mockResolvedValue([{property:{id:42}}]);
  api.resolveApplianceQuestion.mockResolvedValue({status:'ready',itemId:item.id,source,answer:{statements:[{quote:'Remove and rinse the drawer.',page:34}]}});
  show('/my-home/items?home=42&item=7');
  const input=await screen.findByLabelText('Appliance question');
  const question='How do I clean the detergent drawer of my washing machine?';
  fireEvent.change(input,{target:{value:question}});
  fireEvent.click(screen.getByRole('button',{name:'Check operating instructions'}));
  expect(await screen.findByText('Remove and rinse the drawer.')).toBeVisible();
  expect(api.resolveApplianceQuestion).toHaveBeenCalledWith(42,{question,itemId:7,itemSelection:'explicit'});
  expect(api.askItemAI).not.toHaveBeenCalled();
 });
}

for (const role of ['receipt','warranty']) {
  test(`deliberately selected ${role} retains the selected-evidence answer path`,async()=>{
    api.getHomeItem.mockResolvedValue({...item,evidence:[{id:19,name:`Washer ${role}`,role,matchStatus:'user_confirmed',hasText:true}]});
    api.askItemAI.mockResolvedValue({statements:[{answer:'The selected record says this.',quote:'Record passage',sourceId:19}]});
    show('/my-home/items?home=42&item=7');
    fireEvent.click(await screen.findByLabelText(`Washer ${role}`));
    fireEvent.change(screen.getByLabelText('Your question'),{target:{value:'What does this record say?'}});
    fireEvent.click(screen.getByRole('button',{name:'Send question'}));
    expect(await screen.findByText('Record passage')).toBeVisible();
    expect(api.askItemAI).toHaveBeenCalledWith(42,7,{question:'What does this record say?',evidenceIds:[19]});
    expect(api.resolveApplianceQuestion).not.toHaveBeenCalled();
  });
}

test('a device item exposes its sourced journey through the existing private document preview', async()=>{
 api.getHomeItem.mockResolvedValue({...item,record:{...record,name:'LeakBot demonstration',category:'device'},deviceJourney:{version:'device-journey-v1',synthetic:true,deviceLabel:'LeakBot · synthetic demonstration',status:'resolved',boundary:'No live hardware connection.',events:[{id:'install',type:'installation',occurredAt:'2026-12-15',title:'Installation recorded',summary:'Synthetic installation record.',source:{state:'available',documentId:11,label:'Saved installation source'}}]}});
 api.getDocumentPreview.mockResolvedValue({data:{name:'Installation evidence',preview_content:'SYNTHETIC INSTALLATION SOURCE'}});
 show('/my-home/items?home=42&item=7');
 const sourceButton=await screen.findByRole('button',{name:'Open source for Installation recorded'});sourceButton.focus();fireEvent.click(sourceButton);
 expect(await screen.findByText('SYNTHETIC INSTALLATION SOURCE')).toBeInTheDocument();expect(api.getDocumentPreview).toHaveBeenCalledWith(11);
 expect(screen.getByRole('region',{name:'Document preview'})).toHaveFocus();
 expect(screen.getByText('Keep manuals and supporting records with this item.')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Close preview'}));expect(sourceButton).toHaveFocus();
});
