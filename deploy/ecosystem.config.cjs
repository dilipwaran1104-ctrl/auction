// pm2 process definition: keeps the app running and restarts it after a crash or reboot
module.exports = {
  apps: [{
    name: "auction",
    cwd: "/var/www/auction",
    script: "node_modules/next/dist/bin/next",
    args: "start -p 3000 -H 127.0.0.1",
    env: { NODE_ENV: "production" },
    max_memory_restart: "900M",
  }],
};
