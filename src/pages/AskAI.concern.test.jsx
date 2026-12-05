import { act, fireEvent, render, screen } from '@testing-library/react';
import AskAI from './AskAI';
import { askAIChat } from '../api/api';
let mockUser = {id: 7};
const mockLocation = {pathname:'/ask-ai', search:'?propertyId=8', state:null};
jest.mock('react-router-dom', () => ({useLocation:()=>mockLocation,useNavigate:()=>jest.fn(),Link:({children})=><span>{children}</span>}));
jest.mock('../context/AuthContext', () => ({useAuth:()=>({user:mockUser})}));
jest.mock('react-markdown', () => ({__esModule:true,default:({children})=><span>{children}</span>}));
jest.mock('remark-gfm', () => ({__esModule:true,default:()=>{}}));
jest.mock('../api/api', () => ({askAIChat:jest.fn(),getAIChatConversations:jest.fn().mockResolvedValue({conversations:[]}),getSavedNotes:jest.fn().mockResolvedValue([]),getAllSavedItems:jest.fn().mockResolvedValue({data:{notes:[]}})}));
beforeEach(()=>{
 mockUser={id:7};mockLocation.search='?propertyId=8';
 global.ResizeObserver=class{observe(){} disconnect(){}};
 window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=jest.fn();
 window.matchMedia=()=>({matches:true});
 askAIChat.mockResolvedValue({conversation_id:'one',reply:'The inspection checked the kitchen only [1].',chatHistory:[{id:44,userMessage:'Was it checked?'}],concernAccount:{status:'answered',propertyId:8,sources:[{citationNumber:1,excerpt:'Kitchen walls only.',documentId:72,pageNumber:2}]}});
});
async function answer() {
 fireEvent.change(screen.getByPlaceholderText('Ask a property question...'),{target:{value:'Was it checked?'}});
 fireEvent.click(screen.getByRole('button',{name:'Send question'}));
 expect(await screen.findByText('Kitchen walls only.')).toBeVisible();
 expect(screen.getByText('The inspection checked the kitchen only [1].')).toBeVisible();
 expect(screen.queryByRole('button',{name:'Save response'})).toBeNull();
}
test('ordinary Ask renders fresh cited account without an action and clears it on account change',async()=>{
 const view=render(<AskAI/>);await answer();mockUser={id:9};await act(async () => {view.rerender(<AskAI/>);});
 expect(screen.queryByText('Kitchen walls only.')).toBeNull();
 expect(screen.queryByText('The inspection checked the kitchen only [1].')).toBeNull();
});
test('changing selected home discards the previous private account',async()=>{
 const view=render(<AskAI/>);await answer();mockLocation.search='?propertyId=10';await act(async () => {view.rerender(<AskAI/>);});
 expect(screen.queryByText('Kitchen walls only.')).toBeNull();
});
