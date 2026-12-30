import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const PAGE = 'https://will21133.github.io/powersmith/online/';
const TITLE = 'Sample size calculator, free and online · Powersmith';
const TEXT = 'How many participants do you need? Sample size and power for t tests, ANOVA, regression, logistic regression, correlation, chi-square and proportions, with the power curve and the methods paragraph. 在线计算样本量和统计功效，免费，数据不上传。';

/** The page of the online version: what search engines and link previews show, and a policy that keeps everything on the page. */
const onlinePage = (): Plugin => ({
  name: 'online-page',
  transformIndexHtml: (html) =>
    html
      .replace(/<title>.*<\/title>/, `<title>${TITLE}</title>`)
      .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${TEXT}" />
    <link rel="canonical" href="${PAGE}" />
    <meta property="og:title" content="${TITLE}" />
    <meta property="og:description" content="${TEXT}" />
    <meta property="og:url" content="${PAGE}" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'" />`),
});

export default defineConfig(({ mode }) => ({
  root: 'web',
  base: mode === 'online' ? './' : '/',
  plugins: [react(), ...(mode === 'online' ? [onlinePage()] : [])],
  build: { outDir: mode === 'online' ? '../dist-online' : '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:5288' } },
}));
