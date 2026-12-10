import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Login from './Login';
import accounts from '../utils/localPartnerAccounts.json';
let mockSearch = "switch=1";
const mockNavigate = jest.fn();
const mockLogin = jest.fn();
const mockLogout = jest.fn();
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate, useLocation: () => ({}), useSearchParams: () => [new URLSearchParams(mockSearch)], Navigate: () => null }), { virtual: true });
jest.mock('../api/api', () => ({ loginUser: jest.fn(), claimGuestSession: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ login: mockLogin, logout: mockLogout, user: { id: 1, role: 'user' }, loading: false }) }));
jest.mock('../utils/localDemo', () => ({ controlCentreEnabled: () => true, isLocalDemoOrigin: () => true }));
jest.mock('../utils/demoEntry', () => ({ demoReturnTo: () => null, localMayaEntry: () => true, localAddressLookupEnabled: () => true }));
jest.mock('../components/homepage/AccountPage', () => ({ __esModule: true, default: ({ children }) => <main>{children}</main>, AccountPasswordField: props => <input aria-label="Password" {...props} /> }));
const original = { ...process.env };
beforeEach(() => {
  process.env.REACT_APP_LOCAL_ADMIN_LOGIN = 'true';
  process.env.REACT_APP_LOCAL_ANALYST_LOGIN = 'true';
  process.env.REACT_APP_LOCAL_PARTNER_ROLE_LOGIN = 'true';
  process.env.REACT_APP_LOCAL_APPLIANCE_FLOW = 'true';
  mockNavigate.mockReset(); mockLogin.mockReset(); mockLogout.mockReset();
  mockSearch = "switch=1"; sessionStorage.clear(); localStorage.clear(); global.fetch = jest.fn();
});
afterEach(() => { process.env = { ...original }; });
function response(email, role = 'user') { fetch.mockResolvedValue({ ok: true, json: async () => ({ data: { token: 'fixture-session', user: { id: 9, email, role, first_name: 'Synthetic', last_name: 'Account' } } }) }); }
test('keeps the existing Maya, Admin and Analyst switches and explains internal versus client roles', () => {
  render(<Login />);
  expect(screen.getByText('Log in as Maya')).toBeVisible();
  expect(screen.getByText('Admin login · localhost only')).toBeVisible();
  expect(screen.getByText('Log in as Partner Analyst')).toBeVisible();
  expect(screen.getByText('HomeTruth team')).toBeVisible();
  expect(screen.getByText('Partner client team')).toBeVisible();
  expect(screen.getByText(/internal HomeTruth admin/)).toBeVisible();
});
test.each(accounts)('$label opens its own fixed loopback endpoint and partner workspace', async account => {
  response(account.email); render(<Login />);
  fireEvent.click(screen.getByText(`Log in as ${account.label}`));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/partner-programmes', { replace: true }));
  expect(fetch).toHaveBeenCalledWith(`/_local/${account.name}-login`, { method: 'POST', headers: { [`X-HomeTruth-Local-${account.name}`]: '1' } });
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockLogin).toHaveBeenCalledWith('fixture-session', expect.objectContaining({ email: account.email, role: 'user' }));
});
test('partnership manager uses the existing admin login and explicit admin programme destination', async () => {
  response('admin.demo@example.invalid', 'admin'); render(<Login />);
  fireEvent.click(screen.getByText('HomeTruth partnership manager'));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/admin/partner-programmes', { replace: true }));
  expect(fetch).toHaveBeenCalledWith('/_local/admin-login', { method: 'POST', headers: { 'X-HomeTruth-Local-admin': '1' } });
});
test('failed role login exposes a recoverable error and never switches the session', async () => {
  fetch.mockResolvedValue({ ok: false, json: async () => ({ message: 'The local demo sign-in is unavailable.' }) }); render(<Login />);
  fireEvent.click(screen.getByText('Log in as Partner Sponsor'));
  expect(await screen.findByRole('alert')).toHaveTextContent('unavailable');
  expect(mockLogin).not.toHaveBeenCalled(); expect(mockLogout).not.toHaveBeenCalled(); expect(mockNavigate).not.toHaveBeenCalled();
  expect(screen.getByText('Log in as Partner Sponsor')).toBeEnabled();
});
test('additional client roles stay hidden until their explicit flag is enabled', () => {
  process.env.REACT_APP_LOCAL_PARTNER_ROLE_LOGIN = 'false'; render(<Login />);
  expect(screen.queryByText('Log in as Partner Sponsor')).toBeNull();
  expect(screen.queryByText('Log in as Partner Privacy Auditor')).toBeNull();
  expect(screen.getByText('Log in as Partner Analyst')).toBeVisible();
});

test('Maya guest login claims the original conversation instead of bypassing through demo entry', async () => {
 mockSearch='switch=1&redirect=%2Fask-ai&guest_session_id=guest-one';
 response('maya.demo@example.invalid');
 mockLogin.mockImplementation((token,user) => {localStorage.setItem('token',token);localStorage.setItem('userId',user.id);});
 const {claimGuestSession}=require('../api/api');
 claimGuestSession.mockResolvedValue({conversation_id:'claimed-one'});
 render(<Login />);
 expect(screen.getByRole('link',{name:'Create an account'}).href).toContain('guest_session_id=guest-one');
 fireEvent.click(screen.getByText('Log in as Maya'));
 await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/ask-ai',{replace:true,state:{conversationId:'claimed-one'}}));
 expect(claimGuestSession).toHaveBeenCalledWith('guest-one');
 expect(fetch).toHaveBeenCalledWith('/_local/maya-login',expect.any(Object));
});

test('ordinary login honours its task return despite a stale new-user flag', async () => {
 mockSearch='switch=1&redirect=%2Fcontrol-centre%3FpropertyId%3D9';
 localStorage.setItem('new_user','true');
 const { loginUser } = require('../api/api');
 loginUser.mockResolvedValue({data:{token:'ordinary-session',user:{id:22,email:'ordinary@example.invalid',role:'user',first_name:'Ordinary',last_name:'Owner'}}});
 render(<Login />);
 fireEvent.change(screen.getByLabelText('Email'),{target:{value:'ordinary@example.invalid'}});
 fireEvent.change(screen.getByLabelText('Password'),{target:{value:'fixture-password'}});
 fireEvent.click(screen.getByRole('button',{name:'Log in',exact:true}));
 await waitFor(()=>expect(mockNavigate).toHaveBeenCalledWith('/control-centre?propertyId=9',{replace:true,state:{claimHomepageAnswer:false}}));
});

test('claim return signs in Maya directly and preserves exact selection', async () => {
 mockSearch = 'switch=1&redirect=' + encodeURIComponent('/demo/property-claim?selection=demo-brighton%3A456');
 response('maya.demo@example.invalid'); render(<Login />);
 fireEvent.click(screen.getByRole('button',{name:'Log in as Maya'}));
 await waitFor(()=>expect(mockNavigate).toHaveBeenCalledWith('/demo/property-claim?selection=demo-brighton%3A456',expect.anything()));
 expect(mockLogin).toHaveBeenCalled();
});
test('claim return rejects wrong local Maya identity before replacing account', async () => {
 mockSearch = 'switch=1&redirect=' + encodeURIComponent('/demo/property-claim?selection=demo-brighton%3A456');
 response('other@example.invalid'); render(<Login />);
 fireEvent.click(screen.getByRole('button',{name:'Log in as Maya'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('identity could not be verified');
 expect(mockLogin).not.toHaveBeenCalled(); expect(mockLogout).not.toHaveBeenCalled();
});


test.each([
 ['insurer-sponsor','Programme sponsor','sponsor','/partner-programmes'],
 ['insurer-analyst','Programme analyst','analyst','/partner-programmes'],
 ['insurer-auditor','Privacy auditor','privacy_auditor','/partner-programmes'],
 ['insurer-homeowner','Robin · homeowner','homeowner','/partner/kan25-insurer-preview-v1'],
])('insurer shortcut %s binds only its exact synthetic identity to the dedicated API', async (account,label,identity,destination) => {
 process.env.REACT_APP_LOCAL_INSURER_API='true'; process.env.REACT_APP_LOCAL_INSURER_PREVIEW='true';
 response(identity+'.insurer.demo@example.invalid');
 mockLogin.mockImplementation((token,user)=>{localStorage.setItem('token',token);localStorage.setItem('userId',user.id);});
 render(<Login />); fireEvent.click(screen.getByRole('button',{name:label,exact:true}));
 await waitFor(()=>expect(mockNavigate).toHaveBeenCalledWith(destination,{replace:true}));
 const {routeLocalInsurerRequest}=require('../utils/localInsurerSession');
 expect(routeLocalInsurerRequest({url:'/api/partner-programmes',headers:{}},'fixture-session').url).toBe('/_local/insurer-api/api/partner-programmes');
 expect(fetch).toHaveBeenCalledWith('/_local/'+account+'-login',expect.any(Object));
});
test('wrong insurer shortcut identity leaves the current account untouched', async () => {
 process.env.REACT_APP_LOCAL_INSURER_API='true'; process.env.REACT_APP_LOCAL_INSURER_PREVIEW='true';
 response('maya.demo@example.invalid'); render(<Login />);
 fireEvent.click(screen.getByRole('button',{name:'Programme sponsor',exact:true}));
 expect(await screen.findByRole('alert')).toHaveTextContent('identity could not be verified');
 expect(mockLogin).not.toHaveBeenCalled(); expect(mockLogout).not.toHaveBeenCalled(); expect(mockNavigate).not.toHaveBeenCalled();
});
