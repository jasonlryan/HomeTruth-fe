import axios from 'axios';
import { resumeHomeQuestion } from './api';
jest.mock('axios',()=>({create:jest.fn(()=>({post:jest.fn(),interceptors:{request:{use:jest.fn()}}}))}));
const client=axios.create.mock.results[0].value;
test('home continuation preserves original stored turn and keeps external search disabled',async()=>{
 client.post.mockResolvedValue({data:{data:{reply:'Answer'}}});
 expect(await resumeHomeQuestion('My private home question',44,'conversation-one',9)).toEqual({reply:'Answer'});
 expect(client.post).toHaveBeenCalledWith('/api/ai_chat/chat',{userMessage:'My private home question',search_web:false,homeContext:{chatHistoryId:44},conversation_id:'conversation-one',propertyId:9});
});
