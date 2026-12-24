export default function LoadingIndicator({ children }) {
  return <div className="loadingIndicator" role="status"><span className="loadingSpinner" aria-hidden="true" /><span>{children}</span></div>;
}
