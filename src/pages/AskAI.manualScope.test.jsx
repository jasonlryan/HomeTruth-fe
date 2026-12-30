import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AskAI from './AskAI';
import { askAIChat, getSavedNotes } from '../api/api';
import { rememberManualContext, readManualContext } from '../features/items/manualAskContext';
const mockLocation={pathname:'/ask-ai',search:'?propertyId=8',state:null};
jest.mock('react-router-dom',()=>({useLocation:()=>mockLocation,useNavigate:()=>jest.fn(),Link:({children})=><span>{children}</span>}));
jest.mock('../context/AuthContext',()=>({useAuth:()=>({user:{id:7}})}));
jest.mock('react-markdown',()=>({__esModule:true,default:({children})=><span>{children}</span>}));
jest.mock('remark-gfm',()=>({__esModule:true,default:()=>{}}));
jest.mock('../api/api',()=>({
 askAIChat:jest.fn(), getAIChatConversations:jest.fn().mockResolvedValue({conversations:[]}),
 getSavedNotes:jest.fn().mockResolvedValue([]),getAllSavedItems:jest.fn().mockResolvedValue({data:{notes:[]}}),
}));
jest.mock('../features/items/manualAskContext',()=>({...jest.requireActual('../features/items/manualAskContext'),localManualAskEnabled:true}));
beforeEach(()=>{sessionStorage.clear();askAIChat.mockReset();getSavedNotes.mockResolvedValue([]);global.ResizeObserver=class {observe(){} disconnect(){}};window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=jest.fn();});
test('New session clears a prior clarification before sending a fresh question',async()=>{
 rememberManualContext(7,{homeId:8,itemId:2});
 render(<AskAI/>);
 fireEvent.click(screen.getByRole('button',{name:'New session'}));
 expect(readManualContext(7)).toBeNull();
 askAIChat.mockReturnValue(new Promise(()=>{}));
 fireEvent.change(screen.getByPlaceholderText('Ask a property question...'),{target:{value:'How do I clean the detergent drawer?'}});
 fireEvent.click(screen.getByRole('button',{name:'Send question'}));
 await waitFor(()=>expect(askAIChat).toHaveBeenCalled());
 expect(askAIChat.mock.calls[0][5]?.itemId).toBeFalsy();
});

test('keyboard submission switches composers and blocks a second pending send', async () => {
  askAIChat.mockReturnValue(new Promise(() => {}));
  render(<AskAI />);
  const field = () => screen.getByPlaceholderText('Ask a property question...');
  const search = () => screen.getByRole('button', {name:/Search the web/});
  const before = search().getAttribute('aria-pressed');
  fireEvent.click(search());
  field().focus();
  fireEvent.change(field(), {target:{value:'When should I service it?'}});
  fireEvent.keyDown(field(), {key:'Enter'});
  await waitFor(() => expect(askAIChat).toHaveBeenCalledTimes(1));
  expect(field().readOnly).toBe(true);
  expect(search().getAttribute('aria-pressed')).not.toBe(before);
  fireEvent.keyDown(field(), {key:'Enter'});
  fireEvent.click(screen.getByRole('button', {name:'Send question'}));
  expect(askAIChat).toHaveBeenCalledTimes(1);
});
