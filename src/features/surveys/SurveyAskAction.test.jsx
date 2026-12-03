import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SurveyAskAction from './SurveyAskAction';
import { getSurveyFindings, uploadDocument, resumeSurveyQuestion } from '../../api/api';
jest.mock('react-router-dom',()=>({Link:({to,children,...props})=><a href={to} {...props}>{children}</a>}),{virtual:true});
jest.mock('../../api/api',()=>({getSurveyFindings:jest.fn(),uploadDocument:jest.fn(),resumeSurveyQuestion:jest.fn()}));
const answer={status:'answered',propertyId:8,documentId:4,findings:[{text:'The rear gutter is leaking.',citation:{documentId:4,documentName:'Survey.pdf',excerpt:'Repair the leaking rear gutter.',pageNumber:6}}]};
const props={userId:7,messageId:11,action:{actionId:'read_survey_findings',propertyId:8}};
beforeEach(()=>{jest.resetAllMocks();sessionStorage.clear();getSurveyFindings.mockResolvedValue(answer);resumeSurveyQuestion.mockImplementation((question,messageId,scope)=>getSurveyFindings(scope));});
test('reads specific findings and cited passage inline, without requiring Vault',async()=>{
 render(<SurveyAskAction {...props}/>);
 expect(await screen.findByText('The rear gutter is leaking.')).toBeVisible();
 expect(screen.getByText('Repair the leaking rear gutter.')).toBeVisible();
 expect(screen.getByRole('link',{name:'Survey.pdf'})).toHaveAttribute('href','/documents?preview=4');
 expect(getSurveyFindings).toHaveBeenCalledWith({propertyId:8});
});
test('clarifies home and survey once and remembers scoped identifiers without private findings',async()=>{
 getSurveyFindings.mockResolvedValueOnce({status:'choose_property',choices:[{id:8,label:'My home'}]}).mockResolvedValueOnce({status:'choose_document',propertyId:8,choices:[{id:4,label:'Buying survey'}]});
 const view=render(<SurveyAskAction {...props} action={{actionId:'read_survey_findings'}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'My home'}));
 fireEvent.click(await screen.findByRole('button',{name:'Buying survey'}));
 expect(await screen.findByText(answer.findings[0].text)).toBeVisible();
 expect(resumeSurveyQuestion).toHaveBeenLastCalledWith(undefined,11,{propertyId:8,documentId:4});
 expect(sessionStorage.getItem('ht-survey:7:11')).toBe('{"propertyId":8,"documentId":4}');
 view.unmount();render(<SurveyAskAction {...props}/>);
 await waitFor(()=>expect(getSurveyFindings).toHaveBeenCalledTimes(4));
 expect(getSurveyFindings).toHaveBeenLastCalledWith({propertyId:8,documentId:4});
});
test('attaches to authorised home and resumes exact uploaded survey automatically',async()=>{
 getSurveyFindings.mockResolvedValueOnce({status:'missing_survey',propertyId:8,canUpload:true});
 uploadDocument.mockResolvedValue({success:true,data:{results:[{filename:'Survey.pdf',status:'success'}],documents:[{id:4,name:'Survey.pdf',property_link:{propertyId:8}}]}});
 render(<SurveyAskAction {...props}/>);
 fireEvent.change(await screen.findByLabelText('Attach survey'),{target:{files:[new File(['survey'],'Survey.pdf',{type:'application/pdf'})]}});
 expect(await screen.findByText(answer.findings[0].text)).toBeVisible();
 const form=uploadDocument.mock.calls[0][0];expect(form.get('propertyId')).toBe('8');expect(form.get('documentRole')).toBe('survey');
 expect(getSurveyFindings).toHaveBeenLastCalledWith({propertyId:8,documentId:4});
});
test('upload failure keeps attachment and original task available',async()=>{
 getSurveyFindings.mockResolvedValue({status:'missing_survey',propertyId:8,canUpload:true});uploadDocument.mockRejectedValue(Error('offline'));
 render(<SurveyAskAction {...props}/>);
 const input=await screen.findByLabelText('Attach survey');
 fireEvent.change(input,{target:{files:[new File(['survey'],'Survey.pdf',{type:'application/pdf'})]}});
 expect(await screen.findByRole('alert')).toHaveTextContent('Choose the file again to retry');
 expect(input).toBeEnabled();expect(getSurveyFindings).toHaveBeenCalledTimes(1);
});
test('account/home changes discard late private findings',async()=>{
 let finish;getSurveyFindings.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const view=render(<SurveyAskAction {...props}/>);
 getSurveyFindings.mockResolvedValue({status:'missing_survey',propertyId:9,canUpload:true});
 view.rerender(<SurveyAskAction {...props} userId={2} action={{propertyId:9}}/>);
 await screen.findByLabelText('Attach survey');await act(async()=>finish(answer));
 expect(screen.queryByText(answer.findings[0].text)).toBeNull();
 expect(getSurveyFindings).toHaveBeenLastCalledWith({propertyId:9});
});
test('revoked access on reopen never renders persisted findings and retry rechecks',async()=>{
 sessionStorage.setItem('ht-survey:7:11','{"propertyId":8,"documentId":4}');getSurveyFindings.mockRejectedValueOnce(Error('403'));
 render(<SurveyAskAction {...props}/>);fireEvent.click(await screen.findByRole('button',{name:'Try again'}));
 expect(await screen.findByText(answer.findings[0].text)).toBeVisible();expect(getSurveyFindings).toHaveBeenLastCalledWith({propertyId:8,documentId:4});
});

test('fresh request result is rendered once without a duplicate resolver read',async()=>{
 render(<SurveyAskAction {...props} initialResult={answer}/>);
 expect(await screen.findByText(answer.findings[0].text)).toBeVisible();expect(getSurveyFindings).not.toHaveBeenCalled();
});
test('read-only missing evidence offers no upload and denial offers no blind retry',async()=>{
 getSurveyFindings.mockResolvedValueOnce({status:'missing_survey',propertyId:8,canUpload:false,message:'A contributor must add the survey.'});
 const view=render(<SurveyAskAction {...props}/>);await screen.findByText('A contributor must add the survey.');expect(screen.queryByLabelText('Attach survey')).toBeNull();view.unmount();
 getSurveyFindings.mockRejectedValueOnce({response:{status:404}});render(<SurveyAskAction {...props}/>);await screen.findByRole('alert');expect(screen.queryByRole('button',{name:'Try again'})).toBeNull();
});

test('roof question survives re-read and offers confirmation only for a verified writable passage',async()=>{
 const passage={documentId:4,propertyDocumentId:12,pageNumber:6,start:0,end:30,digest:'verified'};
 getSurveyFindings.mockResolvedValue({...answer,canFollowUp:true,findings:[{...answer.findings[0],passage}]});
 render(<SurveyAskAction {...props} question="What did my survey say about the roof?"/>);
 fireEvent.click(await screen.findByRole('button',{name:'Follow up on this finding'}));
 expect(screen.getByRole('form',{name:'Confirm survey follow-up'})).toBeVisible();
 expect(getSurveyFindings).toHaveBeenCalledWith({propertyId:8,question:'What did my survey say about the roof?'});
});

test.each([
 {status:'unsupported',message:'No roof observation was found.',findings:[]},
 {...answer,canFollowUp:false},
 {...answer,canFollowUp:true},
])('unsupported, read-only and unverified sources cannot offer a saved passage reminder',async result=>{
 getSurveyFindings.mockResolvedValue(result);
 render(<SurveyAskAction {...props}/>);
 await waitFor(()=>expect(getSurveyFindings).toHaveBeenCalled());
 if(result.message) await screen.findByText(result.message);else await screen.findByText(answer.findings[0].text);
 expect(screen.queryByRole('button',{name:'Follow up on this finding'})).toBeNull();
});
