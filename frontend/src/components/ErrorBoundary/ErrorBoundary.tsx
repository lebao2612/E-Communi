import React, { Component, ErrorInfo, ReactNode } from 'react';
import { captureFrontendException } from '../../monitoring/sentry';
import './ErrorBoundary.scss';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    errorMessage: string;
    sentryEventId: string | null;
}

class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        errorMessage: '',
        sentryEventId: null,
    };

    public static getDerivedStateFromError(error: Error): Partial<State> {
        return {
            hasError: true,
            errorMessage: error?.message || 'Đã xảy ra lỗi không mong muốn.',
        };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('[ErrorBoundary] Uncaught UI error:', error, errorInfo);
        const eventId = captureFrontendException(error, {
            source: 'react_error_boundary',
            componentStack: errorInfo.componentStack || '',
        });
        if (eventId) {
            this.setState({ sentryEventId: eventId });
        }
    }

    private handleReload = () => {
        window.location.reload();
    };

    private handleGoHome = () => {
        window.location.href = '/';
    };

    public render() {
        if (this.state.hasError) {
            return (
                <div className="bchatErrorBoundary">
                    <div className="errorBoundaryCard">
                        <div className="errorIconBadge">
                            <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                        </div>
                        <h2>Rất tiếc, đã có sự cố hiển thị</h2>
                        <p>
                            Ứng dụng gặp lỗi ngoài ý muốn trong quá trình xử lý giao diện. Bạn có thể tải lại trang
                            hoặc quay về Trang chủ để tiếp tục.
                        </p>
                        {this.state.errorMessage && (
                            <code className="errorCodeSnippet">{this.state.errorMessage}</code>
                        )}
                        {this.state.sentryEventId && (
                            <p className="errorEventId">Mã sự cố: {this.state.sentryEventId}</p>
                        )}
                        <div className="errorBoundaryActions">
                            <button type="button" className="ebBtn secondary" onClick={this.handleGoHome}>
                                Về trang chủ
                            </button>
                            <button type="button" className="ebBtn primary" onClick={this.handleReload}>
                                Tải lại trang
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
