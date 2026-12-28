import type { NextConfig } from 'next';

const config: NextConfig = {
  // Stop development mode from writing extra files into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  serverExternalPackages: ['better-sqlite3'],
};

export default config;
