import React from 'react';
import { captureClientException } from '../observability/sentry';

type ToastBoundaryProps = { children: React.ReactNode };
type ToastBoundaryState = { failed: boolean };

export class ToastBoundary extends React.Component<ToastBoundaryProps, ToastBoundaryState> {
  state: ToastBoundaryState = { failed: false };
  private resetTimer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(): ToastBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    captureClientException(error, { boundary: 'toast' });
    clearTimeout(this.resetTimer);
    this.resetTimer = setTimeout(() => this.setState({ failed: false }), 1000);
  }

  componentWillUnmount() {
    clearTimeout(this.resetTimer);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
