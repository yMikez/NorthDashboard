/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Leitores de arquivo (anexos/RAG) rodam só no servidor e carregam
  // workers/assets próprios — fora do bundle, rastreados no standalone.
  serverExternalPackages: ['unpdf', 'mammoth', 'read-excel-file', '@cantoo/pdf-lib', 'papaparse', 'turndown', 'image-size'],
  // Pretty URLs for the SPA. Each known route is rewritten to the static
  // index.html so the React app boots and reads the path to decide which
  // page to show. Keeps the SPA on a single bundle without exposing
  // /index.html in the address bar.
  async rewrites() {
    return [
      { source: '/', destination: '/index.html' },
      { source: '/overview', destination: '/index.html' },
      { source: '/funnel', destination: '/index.html' },
      { source: '/funnel-sim', destination: '/index.html' },
      { source: '/paggins', destination: '/index.html' },
      { source: '/affiliate-ranking', destination: '/index.html' },
      { source: '/affiliate-overview', destination: '/index.html' },
      { source: '/affiliate-refund', destination: '/index.html' },
      { source: '/leaderboard', destination: '/index.html' },
      { source: '/all-affiliates', destination: '/index.html' },
      { source: '/products', destination: '/index.html' },
      { source: '/transactions', destination: '/index.html' },
      { source: '/platforms', destination: '/index.html' },
      { source: '/health', destination: '/index.html' },
      { source: '/costs', destination: '/index.html' },
      { source: '/insights', destination: '/index.html' },
      { source: '/custos', destination: '/index.html' },
    ];
  },
};

module.exports = nextConfig;
