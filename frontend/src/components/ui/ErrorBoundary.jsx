import { Component } from 'react';

// If one screen crashes, show a calm message with a way out instead of a blank page.
// Written in English and Hindi together: it may run when the language code itself failed.
class ErrorBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error) {
        console.error('Screen crashed:', error);
    }

    // Moving to another page clears the message
    componentDidUpdate(previous) {
        if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <main role="alert" className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
                <div className="glass-card max-w-md space-y-4 p-8 text-center">
                    <h1 className="text-2xl font-semibold text-slate-800">Something went wrong</h1>
                    <p className="text-slate-600">कुछ गड़बड़ हो गई।</p>
                    <p className="text-sm text-slate-500">Your information is safe. Please reload the page. If it happens again, try again after a few minutes.<br />आपकी जानकारी सुरक्षित है। कृपया पेज दोबारा खोलें।</p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Reload / दोबारा खोलें</button>
                        <a className="btn-outline" href="/">Home / होम</a>
                    </div>
                </div>
            </main>
        );
    }
}

export default ErrorBoundary;
