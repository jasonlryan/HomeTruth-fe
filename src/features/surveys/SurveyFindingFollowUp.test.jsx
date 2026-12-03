import { act, fireEvent, render, screen } from '@testing-library/react';
import SurveyFindingFollowUp from './SurveyFindingFollowUp';
import { createPropertyFollowUp } from '../../api/api';
jest.mock('react-router-dom',()=>({Link:({to,children,...props})=><a href={to} {...props}>{children}</a>}),{virtual:true});
jest.mock('../../api/api',()=>({createPropertyFollowUp:jest.fn()}));
const passage={documentId:4,propertyDocumentId:12,pageNumber:2,start:21,end:74,digest:'verified-page-digest'};
const props={propertyId:8,passage,onRefresh:jest.fn()};
beforeAll(()=>Object.defineProperty(window,'crypto',{value:{randomUUID:()=>'6ee6dc37-1c27-4da3-895d-c80c568a3306'},configurable:true}));
beforeEach(()=>{jest.clearAllMocks();createPropertyFollowUp.mockResolvedValue({id:31,propertyId:8,hasSurveyPassage:true});});
async function open(){fireEvent.click(screen.getByRole('button',{name:'Follow up on this finding'}));}
test('only writes after homeowner edits and confirms, preserving precise source and home',async()=>{
 render(<SurveyFindingFollowUp {...props}/>);
 expect(createPropertyFollowUp).not.toHaveBeenCalled();await open();
 fireEvent.change(screen.getByLabelText('Follow-up'),{target:{value:'Ask a roofer to inspect the rear slope'}});
 fireEvent.change(screen.getByLabelText('Due date (optional)'),{target:{value:'2027-01-20'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm and save follow-up'}));
 expect(await screen.findByText('Follow-up saved with this survey passage.')).toBeVisible();
 expect(createPropertyFollowUp).toHaveBeenCalledWith(8,{title:'Ask a roofer to inspect the rear slope',dueDate:'2027-01-20',passage,requestId:expect.any(String)});
 expect(screen.getByRole('link',{name:'Open Control centre'})).toHaveAttribute('href','/control-centre?propertyId=8');
 expect(screen.getByRole('link',{name:'Open saved survey passage'})).toHaveAttribute('href','/documents?propertyId=8&followUp=31');
});
test('uncertain save retries the same request and disables double submission',async()=>{
 let finish;createPropertyFollowUp.mockImplementationOnce(()=>new Promise((resolve,reject)=>{finish=reject;}));
 render(<SurveyFindingFollowUp {...props}/>);await open();
 const button=screen.getByRole('button',{name:'Confirm and save follow-up'});fireEvent.click(button);fireEvent.click(button);
 expect(createPropertyFollowUp).toHaveBeenCalledTimes(1);expect(button).toBeDisabled();
 await act(async()=>finish(Error('network')));await screen.findByRole('alert');
 fireEvent.click(screen.getByRole('button',{name:'Confirm and save follow-up'}));await screen.findByText('Follow-up saved with this survey passage.');
 expect(createPropertyFollowUp.mock.calls[1][1]).toEqual(createPropertyFollowUp.mock.calls[0][1]);
});
test.each([403,404,409])('source/access error %i refreshes in context without passage reselection',async status=>{
 createPropertyFollowUp.mockRejectedValueOnce({response:{status}});
 render(<SurveyFindingFollowUp {...props}/>);await open();fireEvent.click(screen.getByRole('button',{name:'Confirm and save follow-up'}));
 await screen.findByRole('alert');expect(screen.getByRole('button',{name:'Confirm and save follow-up'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Refresh survey answer'}));expect(props.onRefresh).toHaveBeenCalledTimes(1);
});
test('a mismatched home response cannot claim successful save',async()=>{
 createPropertyFollowUp.mockResolvedValueOnce({id:31,propertyId:9,hasSurveyPassage:true});
 render(<SurveyFindingFollowUp {...props}/>);await open();fireEvent.click(screen.getByRole('button',{name:'Confirm and save follow-up'}));
 await screen.findByRole('alert');expect(screen.queryByText('Follow-up saved with this survey passage.')).toBeNull();
});
test('missing precise locator cannot offer a passage-linked save',()=>{
 render(<SurveyFindingFollowUp {...props} passage={{documentId:4,pageNumber:2}}/>);
 expect(screen.queryByRole('button')).toBeNull();
});
test('late save after unmount cannot show another account or home a success',async()=>{
 let finish;createPropertyFollowUp.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const view=render(<SurveyFindingFollowUp {...props}/>);await open();fireEvent.click(screen.getByRole('button',{name:'Confirm and save follow-up'}));view.unmount();
 await act(async()=>finish({id:31,propertyId:8,hasSurveyPassage:true}));expect(screen.queryByText('Follow-up saved with this survey passage.')).toBeNull();
});
