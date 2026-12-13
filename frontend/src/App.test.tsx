import { render, screen } from '@testing-library/react';
import App from './App';

describe('App shell', () => {
  it('renders the product name in the header and sends a signed-out visitor to sign in', async () => {
    localStorage.clear();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Evently' })).toBeInTheDocument();
  });
});
