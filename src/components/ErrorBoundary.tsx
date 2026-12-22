import { Component, type ReactNode } from 'react';

// If one section ever throws while rendering, the rest of the page
// keeps working and the visitor sees a short note instead of a
// blank screen. This is the direct lesson from the Lovable crash.
export default class ErrorBoundary extends Component<
  { children: ReactNode; message: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Section failed to render:', error);
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="rounded-xl border border-border bg-surface p-4 text-muted">
          {this.props.message}
        </p>
      );
    }
    return this.props.children;
  }
}
