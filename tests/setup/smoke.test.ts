import { createElement } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '@/App';

describe('App smoke', () => {
  it('renders application root without crashing', () => {
    render(createElement(App));
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
