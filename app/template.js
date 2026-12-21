// Re-mounted on every navigation, which gives each section a soft fade-in (disabled for reduced motion).
export default function Template({ children }) {
  return <div className="page">{children}</div>;
}
