import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  agentRules: false,
  // The server's own copy of the collected ads, when present. It is not in the repository.
  outputFileTracingIncludes: { '/api/read': ['./dev/ads-raw.json', './dev/readings.json'], '/api/market-live': ['./dev/ads-raw.json', './dev/readings.json'] },
  experimental: { agentUpgrade: false },
};

export default config;
