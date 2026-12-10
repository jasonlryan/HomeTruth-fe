import axios from 'axios';
import { getSurveyFindings } from './api';
jest.mock('axios',()=>({create:jest.fn(()=>({get:jest.fn(),interceptors:{request:{use:jest.fn()},response:{use:jest.fn()}}}))}));
const client=axios.create.mock.results[0].value;
beforeEach(()=>client.get.mockResolvedValue({data:{data:{status:'answered'}}}));
test('refresh sends only identifiers and a bounded topic, never the private question in its URL',async()=>{
 await getSurveyFindings({propertyId:8,documentId:4,question:'What did the survey at my private address say about the roof?',unexpected:'private'});
 expect(client.get).toHaveBeenLastCalledWith('/api/user-documents/survey-findings',{params:{propertyId:8,documentId:4,topic:'roof'}});
});
test('generic survey overview has no invented roof scope',async()=>{
 await getSurveyFindings({propertyId:8,question:'What did my survey flag?'});
 expect(client.get).toHaveBeenLastCalledWith('/api/user-documents/survey-findings',{params:{propertyId:8,documentId:undefined}});
});
