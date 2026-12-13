import { render, screen } from '@testing-library/react';
import App from './App';

describe('App shell', () => {
  it('shows the product name', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /evently/i })).toBeInTheDocument();
  });
});
