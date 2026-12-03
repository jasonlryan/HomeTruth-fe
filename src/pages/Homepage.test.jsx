import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Homepage from './Homepage';
import { askAnonymousAI } from '../api/api';
let mockPathname='/';
jest.mock('../api/api', () => ({ askAnonymousAI: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, loading: false }) }));
jest.mock('react-router-dom', () => ({ Link: props => <a href={props.to}>{props.children}</a>, Navigate: () => null, useLocation: () => ({pathname: mockPathname}), useOutlet: () => null }));
jest.mock('../components/homepage/Journey', () => ({ __esModule: true, default: props => <><button onClick={() => props.ask('How do I use my washing machine?').catch(() => {})}>Ask</button><a href={props.continueQuestionHref}>Continue question</a><a href={props.getAccountLinks().login}>Start record</a></> }));
jest.mock('../components/homepage/QuestionOptions', () => () => null);
beforeEach(() => { mockPathname='/'; sessionStorage.clear(); askAnonymousAI.mockReset(); });
test.each([undefined, '/'])('the live returned session accompanies the question while record setup keeps its destination with questionHome %s', async questionHome => {
 askAnonymousAI.mockResolvedValue({reply: 'Continue with your saved appliance', session_id: 'guest-verified'});
 render(<Homepage questionHome={questionHome} />);
 fireEvent.click(screen.getByText('Ask'));
 await waitFor(() => expect(screen.getByRole('link', {name: 'Continue question'}).href).toContain('guest-verified'));
 const href = new URL(screen.getByRole('link', {name: 'Continue question'}).href);
 expect(href.searchParams.get('guest_session_id')).toBe('guest-verified');
 expect(href.searchParams.get('redirect')).toBe('/ask-ai');
 expect(screen.getByRole('link', {name: 'Start record'})).toHaveAttribute('href', '/login?redirect=%2Fproperty-profile');
 expect(askAnonymousAI).toHaveBeenCalledTimes(1);
});

test('preview sessions do not consume or replace the public handoff', async () => {
 mockPathname='/homepage-preview'; sessionStorage.setItem('home_record_guest_session_id','public-session');
 askAnonymousAI.mockResolvedValue({reply:'Preview answer',session_id:'preview-session'});
 render(<Homepage questionHome="/homepage-preview" />); fireEvent.click(screen.getByText('Ask'));
 await waitFor(() => expect(askAnonymousAI).toHaveBeenCalledWith('How do I use my washing machine?',null));
 expect(screen.getByText('Continue question')).not.toHaveAttribute('href');
 expect(sessionStorage.getItem('home_record_guest_session_id')).toBe('public-session');
});
test('an expired guest ID clears for the next attempt and keeps the same question', async () => {
 sessionStorage.setItem('home_record_guest_session_id','expired');
 askAnonymousAI.mockRejectedValueOnce({response:{status:409,data:{sessionExpired:true}}}).mockResolvedValue({reply:'Answer',session_id:'fresh'});
 render(<Homepage />); fireEvent.click(screen.getByText('Ask'));
 await waitFor(() => expect(sessionStorage.getItem('home_record_guest_session_id')).toBeNull());
 fireEvent.click(screen.getByText('Ask'));
 await waitFor(() => expect(askAnonymousAI).toHaveBeenLastCalledWith('How do I use my washing machine?',null));
});
