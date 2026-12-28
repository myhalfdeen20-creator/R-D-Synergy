import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary.tsx';
import {FeedbackProvider} from './components/FeedbackProvider.tsx';
import {installGlobalChunkRecovery} from './utils/chunkRecovery.ts';
import './index.css';

installGlobalChunkRecovery();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <FeedbackProvider>
        <App />
      </FeedbackProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
