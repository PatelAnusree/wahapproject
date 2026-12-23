import { render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { AuthProvider } from './context/AuthContext';

test('shows the home page', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: [] });
  render(<AuthProvider><App /></AuthProvider>);
  expect(await screen.findByText(/no events matched/i)).toBeInTheDocument();
  expect(screen.getAllByText('WAHAP').length).toBeGreaterThan(0);
});
