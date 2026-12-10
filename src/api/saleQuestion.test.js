import axios from 'axios';
import { askAIChat } from './api';
jest.mock('axios', () => ({create:jest.fn(() => ({post:jest.fn(),interceptors:{request:{use:jest.fn()},response:{use:jest.fn()}}}))}));
const client = axios.create.mock.results[0].value;
const authenticate = client.interceptors.request.use.mock.calls[0][0];
const clientConfiguration = axios.create.mock.calls[0][0];
test('typed sale question uses authenticated API and exact selected-property scope', async () => {
 const question = 'Does my sale include the garage?';
 const answer = {reply:'The sale includes the flat and garage.',saleResult:{propertyId:8}};
 client.post.mockResolvedValue({data:{data:answer}});
 localStorage.setItem('token','synthetic-maya-token');
 expect(authenticate({headers:{}}).headers.Authorization).toBe('synthetic-maya-token');
 expect(clientConfiguration.withCredentials).toBe(true);
 expect(await askAIChat(question,null,false,false,8)).toEqual(answer);
 expect(client.post).toHaveBeenCalledWith('/api/ai_chat/chat',{
   userMessage:question,is_saved:false,search_web:false,propertyId:8,
 });
 localStorage.removeItem('token');
 expect(authenticate({headers:{}}).headers.Authorization).toBeUndefined();
});
