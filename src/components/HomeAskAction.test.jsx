import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import HomeAskAction from './HomeAskAction';
import {resumeHomeQuestion} from '../api/api';
jest.mock('../api/api',()=>({resumeHomeQuestion:jest.fn()}));
beforeEach(()=>jest.clearAllMocks());
const context={status:'property_required',properties:[{id:8,label:'8 First Road'},{id:9,label:'9 Second Road'}]};
test('choosing home resumes original question and turn once, without allowing overlapping choices',async()=>{
 let finish;resumeHomeQuestion.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const resolved=jest.fn();
 render(<MemoryRouter><HomeAskAction question="What is my home worth?" messageId={44} conversationId="conversation-one" initialResult={context} onResolved={resolved}/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'9 Second Road'}));expect(screen.getByRole('button',{name:'8 First Road'})).toBeDisabled();
 expect(resumeHomeQuestion).toHaveBeenCalledWith('What is my home worth?',44,'conversation-one',9);
 const answer={reply:'Scoped answer',chatHistory:[{id:44}]};finish(answer);
 await waitFor(()=>expect(resolved).toHaveBeenCalledWith(answer,{id:9,label:'9 Second Road'}));expect(resumeHomeQuestion).toHaveBeenCalledTimes(1);
});
test('reopened selection reloads authorised homes instead of trusting cached choices',async()=>{
 resumeHomeQuestion.mockResolvedValue({homeContext:context});
 render(<MemoryRouter><HomeAskAction question="My home?" messageId={44} conversationId="conversation-one" onResolved={()=>{}}/></MemoryRouter>);
 expect(await screen.findByRole('button',{name:'8 First Road'})).toBeVisible();expect(resumeHomeQuestion).toHaveBeenCalledWith('My home?',44,'conversation-one');
});
test('unmounted account cannot replace another account answer after a pending selection',async()=>{
 let finish;resumeHomeQuestion.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const resolved=jest.fn();
 const view=render(<MemoryRouter><HomeAskAction question="My home?" messageId={44} initialResult={context} onResolved={resolved}/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'8 First Road'}));view.unmount();finish({reply:'Old account'});await Promise.resolve();expect(resolved).not.toHaveBeenCalled();
});

test('refreshed result cancels a pending selection and replaces stale choices',async()=>{
 let finish;resumeHomeQuestion.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const resolved=jest.fn();
 const props={question:'My home?',messageId:44,initialResult:context,onResolved:resolved};
 const view=render(<MemoryRouter><HomeAskAction {...props}/></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'8 First Road'}));
 view.rerender(<MemoryRouter><HomeAskAction {...props} initialResult={{status:'property_required',properties:[{id:10,label:'10 Current Road'}]}}/></MemoryRouter>);
 expect(screen.queryByRole('button',{name:'8 First Road'})).toBeNull();
 expect(screen.getByRole('button',{name:'10 Current Road'})).toBeEnabled();
 finish({reply:'Stale selection'});await Promise.resolve();expect(resolved).not.toHaveBeenCalled();
});
