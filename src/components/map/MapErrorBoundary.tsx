'use client';

import { Component, type ReactNode } from 'react';

/**
 * Хваща грешки при рендериране/зареждане на картата (напр. неуспешно теглене на библиотеката)
 * и вместо бял екран показва запасния вариант.
 */
export class MapErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode; onError?: (error: unknown) => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[map] Картата не тръгна, показва се запасният вариант.', error);
    this.props.onError?.(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
