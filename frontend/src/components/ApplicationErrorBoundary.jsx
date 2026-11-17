import { Component } from "react";

export default class ApplicationErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="ab-session-restoring" role="alert">
          <h1>The workspace could not open</h1>
          <p>
            Reload to try again. Unsaved edits may need to be entered again.
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload workspace
          </button>
          <a href="/">Return to Home</a>
        </main>
      );
    }
    return this.props.children;
  }
}
