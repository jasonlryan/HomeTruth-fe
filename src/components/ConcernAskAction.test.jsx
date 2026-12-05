import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConcernAskAction from './ConcernAskAction';
import { resumeConcernQuestion } from '../api/api';
jest.mock('../api/api', () => ({ resumeConcernQuestion: jest.fn() }));
const question = 'Was the earlier damp repaired and checked?';
const action = { actionId: 'select_property_concern', propertyId: 9, options: [{concernId: 3, label: 'Damp by the kitchen'}, {concernId: 4, label: 'Roof staining'}] };
const initialResult = { actions: [action], concernAccount: {status: 'clarification'} };
beforeEach(() => jest.clearAllMocks());
function mount(props = {}) { return render(<MemoryRouter><ConcernAskAction userId={1} question={question} messageId={44} conversationId="one" action={action} initialResult={initialResult} {...props}/></MemoryRouter>); }
test('choosing a concern preserves the exact question, selected home and original turn, with one in-flight request', async () => {
  let finish; resumeConcernQuestion.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const onResolved = jest.fn(); mount({ onResolved });
  fireEvent.click(screen.getByRole('button', {name: 'Damp by the kitchen'}));
  expect(screen.getByRole('button', {name: 'Roof staining'})).toBeDisabled();
  expect(resumeConcernQuestion).toHaveBeenCalledWith(question, 44, 'one', 9, 3);
  const answer = { concernAccount: {status: 'answered', sources: [{citationNumber: 1, excerpt: 'Inspected the kitchen only.', documentId: 72, pageNumber: 2}]}, actions: []};
  finish(answer);
  expect(await screen.findByText('Inspected the kitchen only.')).toBeVisible();
  expect(screen.getByRole('link', {name: 'Source document'})).toHaveAttribute('href', '/documents?preview=72');
  expect(screen.getByText(/page 2/)).toBeVisible();
  expect(onResolved).toHaveBeenCalledWith(answer);
  expect(resumeConcernQuestion).toHaveBeenCalledTimes(1);
});
test('reopened clarification reloads current readable choices instead of replaying stored options', async () => {
  resumeConcernQuestion.mockResolvedValue({actions: [{...action, options: [{concernId: 5, label: 'Currently readable evidence'}]}]});
  mount({initialResult: null});
  expect(screen.queryByText('Damp by the kitchen')).toBeNull();
  expect(await screen.findByRole('button', {name: 'Currently readable evidence'})).toBeVisible();
});
test('an unmounted account cannot receive a late private answer', async () => {
  let finish; resumeConcernQuestion.mockImplementation(() => new Promise(resolve => {finish = resolve;}));
  const onResolved = jest.fn(); const view = mount({onResolved});
  fireEvent.click(screen.getByRole('button', {name: 'Damp by the kitchen'}));
  view.unmount(); finish({concernAccount: {status: 'answered'}});
  await Promise.resolve(); expect(onResolved).not.toHaveBeenCalled();
});
test('failed selection keeps original choices and allows retry without an invented answer', async () => {
  resumeConcernQuestion.mockRejectedValue(new Error('unavailable')); mount();
  fireEvent.click(screen.getByRole('button', {name: 'Damp by the kitchen'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('original question and home are still here');
  await waitFor(() => expect(screen.getByRole('button', {name: 'Damp by the kitchen'})).toBeEnabled());
});
test('reopening failure offers a deliberate retry, without an automatic loop', async () => {
  resumeConcernQuestion.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(initialResult);
  mount({initialResult: null});
  fireEvent.click(await screen.findByRole('button', {name: 'Try again'}));
  expect(await screen.findByRole('button', {name: 'Damp by the kitchen'})).toBeVisible();
  expect(resumeConcernQuestion).toHaveBeenCalledTimes(2);
});
test('reopened answered turn re-reads its original concern and home before displaying any source', async () => {
  const readAction = {actionId: 'read_property_concern',propertyId: 9,concernId: 3};
  resumeConcernQuestion.mockResolvedValue({actions:[readAction],concernAccount:{status:'unavailable',sources:[]}});
  mount({initialResult:null,action:readAction});
  await waitFor(() => expect(resumeConcernQuestion).toHaveBeenCalledWith(question,44,'one',9,3));
  expect(screen.queryByRole('blockquote')).toBeNull();
  expect(screen.queryByRole('button',{name:'Damp by the kitchen'})).toBeNull();
});
