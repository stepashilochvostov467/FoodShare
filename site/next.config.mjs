const nextConfig = {
  allowedDevOrigins: ['localhost', '127.0.0.1', '192.168.31.196'],
  turbopack: {
    root: process.cwd(),
  },
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
