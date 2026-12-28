import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { AuthProvider, removeToken, setToken } from './context/AuthContext';

let account;
const json = (data) => ({ ok: true, json: async () => data });
const event = (id, owner) => ({ _id: id, name: `Event ${id}`, type: 'fest', city: 'Pune', status: 'pending', createdBy: { _id: owner, name: owner } });

beforeEach(() => {
  account = null;
  removeToken();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(axios, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/api/events/mine')) return { data: event('mine', 'me') };
    if (url.endsWith('/api/events/theirs')) return { data: event('theirs', 'someone') };
    return { data: [] };
  });
  global.fetch = jest.fn(async (url) => {
    if (url.endsWith('/api/auth/me')) return account ? json({ user: account }) : { ok: false, json: async () => ({}) };
    if (url.includes('/api/events?all=true')) return json([event('one', 'me')]);
    if (url.endsWith('/requests')) return json({ requests: [] });
    if (url.endsWith('/users')) return json({ users: [] });
    return json({ success: true });
  });
});

const openAs = (role, path) => {
  if (role) {
    account = { id: 'me', name: 'Sam', role, city: 'Pune' };
    setToken('t');
  }
  window.history.pushState({}, '', path);
  render(<AuthProvider><App /></AuthProvider>);
};

test('shows the home page', async () => {
  openAs(null, '/');
  expect(await screen.findByText(/no events in Pune yet|no events yet/i)).toBeInTheDocument();
  expect(screen.getAllByText('WAHAP').length).toBeGreaterThan(0);
});

test('the admin dashboard has the header and footer, and approves events', async () => {
  openAs('admin', '/admin');
  expect(await screen.findByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Admin Dashboard' })).toHaveAttribute('href', '/admin');
  expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /approve/i }));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/api/events/one/approve'), expect.objectContaining({ method: 'PUT' })));
  expect(await screen.findByText(/is approved and public/)).toBeInTheDocument();
});

test('an organizer\'s Dashboard link goes to their own dashboard, never the admin one', async () => {
  openAs('organizer', '/organizer');
  expect(await screen.findByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/organizer');
  expect(screen.queryByRole('link', { name: 'Admin Dashboard' })).toBeNull();
});

test('an attendee sees no dashboard link, and /admin sends them home', async () => {
  openAs('user', '/admin');
  expect(await screen.findByRole('link', { name: 'Profile' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /dashboard/i })).toBeNull();
  expect(window.location.pathname).toBe('/');
});

test('organizers can open their own event for editing, but not someone else\'s', async () => {
  openAs('organizer', '/organizer/edit/theirs');
  expect(await screen.findByText('This is not your event')).toBeInTheDocument();
});

test('organizers can edit their own event', async () => {
  openAs('organizer', '/organizer/edit/mine');
  expect(await screen.findByDisplayValue('Event mine')).toBeInTheDocument();
});

test('a login change in another tab updates this one', async () => {
  openAs('admin', '/admin');
  await screen.findByRole('link', { name: 'Admin Dashboard' });
  account = { id: 'me', name: 'Olga', role: 'organizer', city: 'Pune' };
  await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'wahap_token' })));
  expect(await screen.findByText('Hi, Olga')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Admin Dashboard' })).toBeNull();
});
