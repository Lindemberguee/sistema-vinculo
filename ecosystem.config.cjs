/**
 * PM2 production entrypoint.
 *
 * The supervisor starts both the Next.js web app and the BullMQ worker and
 * shuts them down together. Keep one PM2 instance: clustering this script
 * would duplicate workers and process the same queues concurrently.
 */
module.exports = {
  apps: [
    {
      name: "sistema-vinculo",
      cwd: __dirname,
      script: "scripts/start-prod.mjs",
      interpreter: "node",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      min_uptime: "10s",
      max_restarts: 10,
      restart_delay: 3000,
      kill_timeout: 15000,
      time: true,
      env: {
        NODE_ENV: "production",
        PORT: "8090",
        TZ: "America/Sao_Paulo",
      },
    },
  ],
};
