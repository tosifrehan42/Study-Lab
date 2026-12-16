import { ErrorBoundary } from '@/components';
import { useTheme } from '@/hooks/useTheme';
import { RootLayout } from '@/layouts/RootLayout';
import { HomePage } from '@/pages/HomePage';

export function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <ErrorBoundary>
      <RootLayout theme={theme} onToggleTheme={toggleTheme}>
        <HomePage />
      </RootLayout>
    </ErrorBoundary>
  );
}

export default App;
