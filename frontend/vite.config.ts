import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { sentryVitePlugin } from '@sentry/vite-plugin';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const sentryAuthToken = env.SENTRY_AUTH_TOKEN || '';
  const sentryOrg = env.SENTRY_ORG || '';
  const sentryProject = env.SENTRY_PROJECT || '';
  const enableSentrySourcemaps = Boolean(
    mode === 'production' && sentryAuthToken && sentryOrg && sentryProject
  );

  return {
    plugins: [
      react(),
      ...(enableSentrySourcemaps
        ? [
            sentryVitePlugin({
              org: sentryOrg,
              project: sentryProject,
              authToken: sentryAuthToken,
              sourcemaps: {
                filesToDeleteAfterUpload: ['dist/**/*.map'],
              },
            }),
          ]
        : []),
    ],
    envPrefix: ['VITE_', 'REACT_APP_'],
    server: {
      port: 3000,
      open: true,
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler',
          silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions'],
        },
      },
    },
    build: {
      sourcemap: enableSentrySourcemaps ? 'hidden' : false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('@sentry')) return 'vendor-sentry';
            if (id.includes('socket.io-client') || id.includes('peerjs')) return 'vendor-realtime';
            if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    define: {
      'process.env': {
        REACT_APP_API_URL: env.REACT_APP_API_URL || 'http://localhost:5000',
        REACT_APP_REALTIME_URL: env.REACT_APP_REALTIME_URL || env.REACT_APP_API_URL || 'http://localhost:5000',
        REACT_APP_WEBRTC_ICE_SERVERS: env.REACT_APP_WEBRTC_ICE_SERVERS || '',
        REACT_APP_GOOGLE_CLIENT_ID: env.REACT_APP_GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID || '',
        REACT_APP_SENTRY_DSN: env.REACT_APP_SENTRY_DSN || env.VITE_SENTRY_DSN || '',
        REACT_APP_SENTRY_ENVIRONMENT: env.REACT_APP_SENTRY_ENVIRONMENT || env.VITE_SENTRY_ENVIRONMENT || mode,
        REACT_APP_SENTRY_TRACES_SAMPLE_RATE:
          env.REACT_APP_SENTRY_TRACES_SAMPLE_RATE || env.VITE_SENTRY_TRACES_SAMPLE_RATE || '0.1',
        REACT_APP_SENTRY_RELEASE: env.REACT_APP_SENTRY_RELEASE || env.VITE_SENTRY_RELEASE || '',
      },
    },
  };
});
