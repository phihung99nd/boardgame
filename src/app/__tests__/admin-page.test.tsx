import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '@/App';
import type { GameManifest } from '@/core';
import { createGameRegistry } from '@/registry/game-registry';
import { AdminPage } from '@/app/pages/AdminPage';

const gameA: GameManifest = {
  id: 'game-alpha',
  name: 'Cờ Alpha',
  shortDescription: 'Mô tả cờ Alpha',
  rulesSummary: ['Luật 1'],
  minPlayers: 2,
  maxPlayers: 4,
  estimatedMinutes: 10,
  tags: ['chiến thuật'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: {},
};

const gameB: GameManifest = {
  id: 'game-beta',
  name: 'Cờ Beta 3D',
  shortDescription: 'Mô tả cờ Beta',
  rulesSummary: ['Luật 1'],
  minPlayers: 2,
  maxPlayers: 6,
  estimatedMinutes: 20,
  tags: ['vui'],
  supportsBots: false,
  renderMode: '3d',
  defaultConfig: {},
};

describe('AdminPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('lists all discovered games, toggles enable/disable live, filters, and resets overrides', () => {
    const registry = createGameRegistry(
      {
        '../games/game-alpha/manifest.ts': { manifest: gameA },
        '../games/game-beta/manifest.ts': { manifest: gameB },
      },
      {},
      {
        staticDisabledGameIds: ['game-beta'],
        useLocalStorageOverride: true,
      }
    );

    render(
      <MemoryRouter>
        <AdminPage registry={registry} />
      </MemoryRouter>
    );

    expect(screen.getByText('Cờ Alpha')).toBeInTheDocument();
    expect(screen.getByText('Cờ Beta 3D')).toBeInTheDocument();
    expect(screen.getByText('VITE_DISABLED_GAMES=game-beta')).toBeInTheDocument();

    // Disable Cờ Alpha
    fireEvent.click(screen.getByRole('switch', { name: /tắt cờ alpha/i }));
    expect(registry.isGameEnabled('game-alpha')).toBe(false);
    expect(
      screen.getByText('VITE_DISABLED_GAMES=game-alpha,game-beta')
    ).toBeInTheDocument();

    // Re-enable Cờ Beta 3D
    fireEvent.click(screen.getByRole('switch', { name: /bật cờ beta 3d/i }));
    expect(registry.isGameEnabled('game-beta')).toBe(true);

    // Filter by disabled tab
    fireEvent.click(screen.getByRole('tab', { name: /đang tắt \(1\)/i }));
    expect(screen.getByText('Cờ Alpha')).toBeInTheDocument();
    expect(screen.queryByText('Cờ Beta 3D')).not.toBeInTheDocument();

    // Reset back to source config
    fireEvent.click(screen.getByRole('button', { name: /khôi phục mặc định/i }));
    expect(registry.isGameEnabled('game-alpha')).toBe(true);
    expect(registry.isGameEnabled('game-beta')).toBe(false);
    expect(registry.hasLocalOverride()).toBe(false);
  });

  it('supports enabling all, disabling all, and searching by name or id', () => {
    const registry = createGameRegistry(
      {
        '../games/game-alpha/manifest.ts': { manifest: gameA },
        '../games/game-beta/manifest.ts': { manifest: gameB },
      },
      {},
      { useLocalStorageOverride: false }
    );

    render(
      <MemoryRouter>
        <AdminPage registry={registry} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /tắt tất cả/i }));
    expect(registry.listManifests()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /bật tất cả/i }));
    expect(registry.listManifests()).toHaveLength(2);

    fireEvent.change(screen.getByLabelText(/tìm kiếm game/i), {
      target: { value: 'game-beta' },
    });
    expect(screen.queryByText('Cờ Alpha')).not.toBeInTheDocument();
    expect(screen.getByText('Cờ Beta 3D')).toBeInTheDocument();
  });

  it('navigates from HomePage to /admin when clicking the Quản trị link in App', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    const adminLink = screen.getByRole('link', { name: /quản trị game/i });
    fireEvent.click(adminLink);

    expect(
      await screen.findByRole('heading', { name: /quản lý nạp boardgame/i })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/admin');
  });
});
