import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Dashboard from './Dashboard';
import AuthenticatedLayout from '../layout/AuthenticatedLayout';
import { getAllSavedItems, getUserDocuments, recordPilotDailyActivity } from '../api/api';
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 7 } }) }));
jest.mock('../api/api', () => ({ getAllSavedItems: jest.fn(), getUserDocuments: jest.fn(), recordPilotDailyActivity: jest.fn() }));
jest.mock('../components/Sidebar', () => () => <nav aria-label="Home navigation" />);
jest.mock('../components/Topbar', () => () => <div>Account controls</div>);
jest.mock('../components/Footer', () => () => null);
jest.mock('../components/PropertyDetailModal', () => () => null);
jest.mock('react-markdown', () => () => null);
jest.mock('remark-gfm', () => () => null);
beforeEach(() => {
 localStorage.clear(); sessionStorage.clear();
 for (const key of ['require_profile', 'new_user', 'onboarding_lock', 'quiz_modal_active']) localStorage.setItem(key, 'true');
 getAllSavedItems.mockResolvedValue({ data: { items: [] } });
 getUserDocuments.mockResolvedValue({ data: { documents: [] } });
 recordPilotDailyActivity.mockResolvedValue({});
});
function ContinuedQuestion() {
 const {state}=useLocation();
 const {readQuestionHandoff}=require('../utils/questionHandoff');
 return <h1>Question continued: {readQuestionHandoff(state,7)}</h1>;
}
test('ordinary account can ask from legacy dashboard despite stale onboarding flags', async () => {
 render(<MemoryRouter initialEntries={['/dashboard']}><Routes><Route element={<AuthenticatedLayout />}><Route path="dashboard" element={<Dashboard />} /><Route path="ask-ai" element={<ContinuedQuestion />} /></Route><Route path="welcome" element={<h1>Unexpected onboarding</h1>} /></Routes></MemoryRouter>);
 expect(screen.getByRole('navigation', {name:'Home navigation'})).toBeVisible();
 const input = screen.getByRole('textbox');
 fireEvent.change(input, { target: { value: 'What did my survey flag?' } });
 fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
 expect(await screen.findByText('Question continued: What did my survey flag?')).toBeVisible();
 expect(localStorage.getItem('dashboard_query')).toBeNull();
 expect(localStorage.getItem('quiz_completed')).toBeNull();
});
test.each(['/control-centre', '/documents', '/welcome'])('navigation remains accessible on %s with stale flags', path => {
 render(<MemoryRouter initialEntries={[path]}><Routes><Route element={<AuthenticatedLayout />}><Route path="*" element={<p>Chosen task</p>} /></Route></Routes></MemoryRouter>);
 expect(screen.getByRole('navigation', {name:'Home navigation'})).toBeVisible();
 expect(screen.getByText('Chosen task')).toBeVisible();
});

test('welcome offers a task without prompting or completing a quiz', async () => {
 const WelcomePage = require('./WelcomePage').default;
 render(<MemoryRouter initialEntries={['/welcome']}><Routes><Route path="welcome" element={<WelcomePage />} /><Route path="ask-ai" element={<h1>Ask task</h1>} /></Routes></MemoryRouter>);
 fireEvent.click(screen.getByRole('button',{name:'Ask HomeTruth'}));
 expect(await screen.findByText('Ask task')).toBeVisible();
 expect(localStorage.getItem('quiz_completed')).toBeNull();
});
