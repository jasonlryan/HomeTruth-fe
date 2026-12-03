import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ControlCentre from './ControlCentre';
import { getPropertyRecords,getPropertyTasks } from '../api/api';
jest.mock('../context/AuthContext',()=>({useAuth:()=>({user:{id:7}})}));
jest.mock('../api/api',()=>({getPropertyRecords:jest.fn(),getPropertyTasks:jest.fn()}));
jest.mock('../components/QuoteRequest',()=>()=>null);
beforeEach(()=>{getPropertyRecords.mockResolvedValue([{property:{id:8},currentAddress:{addressLine1:'8 First Road'},relationship:{permissionLevel:'manage'}},{property:{id:9},currentAddress:{addressLine1:'9 Second Road'},relationship:{permissionLevel:'manage'}}]);getPropertyTasks.mockResolvedValue([]);});
test('Control Centre Ask carries selected authorised home instead of asking again',async()=>{
 render(<MemoryRouter initialEntries={['/control-centre?propertyId=9']}><ControlCentre/></MemoryRouter>);
 expect(await screen.findByRole('link',{name:'Ask about this home'})).toHaveAttribute('href','/ask-ai?propertyId=9');
});
test('unavailable requested home cannot supply Ask context',async()=>{
 render(<MemoryRouter initialEntries={['/control-centre?propertyId=100']}><ControlCentre/></MemoryRouter>);
 await screen.findByText('That home is unavailable. Choose a home you can access.');
 expect(screen.queryByRole('link',{name:'Ask about this home'})).toBeNull();
});
