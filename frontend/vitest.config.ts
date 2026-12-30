import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    'process.env': {
      REACT_APP_API_URL: 'http://localhost:5000',
      REACT_APP_REALTIME_URL: 'http://localhost:5000',
      REACT_APP_WEBRTC_ICE_SERVERS: '',
      REACT_APP_GOOGLE_CLIENT_ID: 'test-google-client-id',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/setupTests.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    css: false,
  },
});
