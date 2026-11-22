import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-[40vh] w-full max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
          <div className="pastel-mint sticky-note w-full rotate-[-1deg] rounded-xl p-8 shadow-md">
            <h1 className="font-hand text-3xl font-semibold text-on-surface">
              Fridge hiccup
            </h1>
            <p className="mt-2 text-sm text-on-surface-variant">
              Something spilled on the counter. Try refreshing the page.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
              className="mt-6 rounded-lg bg-accent-green px-5 py-2.5 text-sm font-bold text-white shadow-sm"
            >
              Reload kitchen
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
