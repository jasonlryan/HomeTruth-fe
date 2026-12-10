import { act, fireEvent, render, screen } from '@testing-library/react';
import AskAI from './AskAI';
import { askAIChat, getAIChatConversations, getSavedNotes, getAllSavedItems } from '../api/api';
let mockUser = {id: 7};
const mockLocation = {pathname:'/ask-ai', search:'?propertyId=8', state:null};
jest.mock('react-router-dom', () => ({useLocation:()=>mockLocation,useNavigate:()=>jest.fn(),Link:({children})=><span>{children}</span>}));
jest.mock('../context/AuthContext', () => ({useAuth:()=>({user:mockUser})}));
jest.mock('react-markdown', () => ({__esModule:true,default:({children})=><span>{children}</span>}));
jest.mock('remark-gfm', () => ({__esModule:true,default:()=>{}}));
jest.mock('../api/api', () => ({askAIChat:jest.fn(),getAIChatConversations:jest.fn().mockResolvedValue({conversations:[]}),getSavedNotes:jest.fn().mockResolvedValue([]),getAllSavedItems:jest.fn().mockResolvedValue({data:{notes:[]}})}));
const question = 'Does my sale include the garage?';
const reply = 'Synthetic example. The sale includes the flat TEST-FLAT-01 and garage TEST-GARAGE-02. Source: Flat title extract, 2026-11-19. Source: Garage title extract, 2026-11-19.';
beforeEach(() => {
 mockUser = {id:7}; mockLocation.search = '?propertyId=8';
 jest.clearAllMocks();
 getAIChatConversations.mockResolvedValue({conversations:[]});
 getSavedNotes.mockResolvedValue([]);
 getAllSavedItems.mockResolvedValue({data:{notes:[]}});
 global.ResizeObserver = class {observe() {} disconnect() {}};
 window.requestAnimationFrame = () => 1; window.cancelAnimationFrame = jest.fn();
 window.matchMedia = () => ({matches:true});
 askAIChat.mockResolvedValue({conversation_id:'sale-one', reply,
   chatHistory:[{id:44,userMessage:question,assistantReply:reply}]});
});
async function ask() {
 fireEvent.change(screen.getByPlaceholderText('Ask a property question...'), {target:{value:question}});
 fireEvent.click(screen.getByRole('button', {name:'Send question'}));
 expect(await screen.findByText(reply)).toBeVisible();
 expect(askAIChat).toHaveBeenCalledWith(question,null,false,false,8,null);
}
test('normal typed Ask sends the selected home and displays the bounded source-bearing sale answer', async () => {
 render(<AskAI/>); await ask();
 expect(screen.getAllByText(question).length).toBeGreaterThan(0);
 expect(screen.queryByRole('button', {name:/choose.*garage/i})).toBeNull();
});
test('sale answer is discarded when the signed-in account changes', async () => {
 const view = render(<AskAI/>); await ask(); mockUser = {id:9};
 await act(async () => view.rerender(<AskAI/>));
 expect(screen.queryByText(reply)).toBeNull();
});
test('sale answer is discarded when the selected home changes', async () => {
 const view = render(<AskAI/>); await ask(); mockLocation.search = '?propertyId=10';
 await act(async () => view.rerender(<AskAI/>));
 expect(screen.queryByText(reply)).toBeNull();
});
