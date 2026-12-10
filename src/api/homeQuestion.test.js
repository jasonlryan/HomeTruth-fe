import axios from 'axios';
import { resumeHomeQuestion } from './api';
jest.mock('axios',()=>({create:jest.fn(()=>({post:jest.fn(),interceptors:{request:{use:jest.fn()},response:{use:jest.fn()}}}))}));
const client=axios.create.mock.results[0].value;
test('home continuation preserves original stored turn and keeps external search disabled',async()=>{
 client.post.mockResolvedValue({data:{data:{reply:'Answer'}}});
 expect(await resumeHomeQuestion('My private home question',44,'conversation-one',9)).toEqual({reply:'Answer'});
 expect(client.post).toHaveBeenCalledWith('/api/ai_chat/chat',{userMessage:'My private home question',search_web:false,homeContext:{chatHistoryId:44},conversation_id:'conversation-one',propertyId:9});
});

test('concern continuation carries exact original question and authorised scope with public search disabled', async () => {
 const {resumeConcernQuestion}=require('./api');
 client.post.mockResolvedValue({data:{data:{concernAccount:{status:'answered'}}}});
 await resumeConcernQuestion('Was the earlier damp repaired?',44,'one',9,3);
 expect(client.post).toHaveBeenLastCalledWith('/api/ai_chat/chat',{userMessage:'Was the earlier damp repaired?',search_web:false,concernContext:{chatHistoryId:44,concernId:3},conversation_id:'one',propertyId:9});
});
