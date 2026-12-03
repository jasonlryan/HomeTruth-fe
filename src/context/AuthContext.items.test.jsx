import { render, screen, fireEvent } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { itemDraftKey, saveItemDraft } from '../features/items/itemDraft';
function Controls() {
  const { logout } = useAuth();
  return <button onClick={logout}>Sign out</button>;
}
test('real logout clears appliance drafts while preserving unrelated tab storage', () => {
  localStorage.setItem('token', 'synthetic-token');
  const key = itemDraftKey('owner', 42, 7);
  saveItemDraft(key, { mode: 'edit', draft: { name: 'Private appliance' } });
  sessionStorage.setItem('unrelated', 'preserved');
  render(<AuthProvider><Controls /></AuthProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem('token')).toBeNull();
  expect(sessionStorage.getItem('unrelated')).toBe('preserved');
  sessionStorage.clear(); localStorage.clear();
});
