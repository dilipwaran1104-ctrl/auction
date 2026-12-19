# Hosting the auction on a Hostinger VPS

> **Note:** this guide is for a plain Ubuntu VPS. Your VPS runs **Coolify** (it already uses ports 80/443), so use [DEPLOY-COOLIFY.md](DEPLOY-COOLIFY.md) instead.

Nothing here deploys by itself. You run each step; every step says what it does.
Time needed: about 45 minutes the first time.

What you end up with: `https://your-domain` (TV screen at `/auction/live`, admin at `/admin`),
PostgreSQL and the app running on your VPS, restarting automatically after a reboot.

## 0. What to buy / choose in Hostinger

- **VPS plan:** KVM 1 or KVM 2 is enough (2–4 GB RAM; the build needs about 2 GB).
- **Operating system:** *Ubuntu 24.04 (plain OS, no panel)*.
- **A domain name** pointing at the VPS (strongly recommended: the admin login cookie only works over HTTPS).
  In hPanel > Domains > DNS, add an **A record**: name `@` (or `auction` for a subdomain), value = your VPS IP.
- Note the VPS **IP address** and set a **root password** (hPanel > VPS > Overview).

## 1. Pack the project on your PC

In PowerShell, in `D:\auction`:

```powershell
powershell -File deploy\pack.ps1
```

This creates the folder `D:\auction\deploy-bundle` with three files:
`auction-code.tar.gz` (the program), `auction-db.sql` (all teams, players, bids and history), `auction-uploads.tar.gz` (photos and logos).
It contains no passwords (`.env` is left out). Re-run it any time to refresh the data.

## 2. Make your admin password and secret (on your PC)

```powershell
node scripts\make-admin-hash.mjs "choose-a-long-password-here"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The first prints a line starting `ADMIN_PASSWORD_HASH_B64=`, the second a long random text (the `SESSION_SECRET`).
Keep both in a text file for step 4. Use a NEW password, not your local test one.

## 3. Copy the files to the VPS

Replace `YOUR_IP` with the VPS IP (it asks for the root password):

```powershell
scp deploy-bundle\* deploy\server-setup.sh deploy\nginx-auction.conf deploy\ecosystem.config.cjs deploy\env.production.example root@YOUR_IP:/root/
```

The photos file is about 160 MB, so this can take a few minutes.

## 4. Set up the server (one time)

```powershell
ssh root@YOUR_IP
```

Then on the server:

```bash
bash /root/server-setup.sh
```

It installs Node.js, PostgreSQL 18, nginx and the firewall, and creates an empty database.
The database password is saved in `/root/auction-db-password.txt` (view it with `cat /root/auction-db-password.txt`).

## 5. Install the app (on the server)

```bash
cd /var/www/auction
tar -xzf /root/auction-code.tar.gz
tar -xzf /root/auction-uploads.tar.gz -C /var/www/auction-uploads
cp /root/ecosystem.config.cjs /var/www/auction/
cp /root/env.production.example /var/www/auction/.env
nano /var/www/auction/.env        # replace the 3 CHANGE_ME values: DB password (step 4), SESSION_SECRET and ADMIN hash (step 2)
chmod 600 .env
chown -R auction:auction /var/www/auction /var/www/auction-uploads
```

Load your data, build and start (still on the server):

```bash
sudo -u postgres psql -d auction -f /root/auction-db.sql
sudo -u postgres psql -d auction -c 'GRANT ALL ON ALL TABLES IN SCHEMA public TO auction; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO auction; ALTER SCHEMA public OWNER TO auction;'
sudo -u auction bash -c 'cd /var/www/auction && npm ci && npx prisma generate && npx prisma migrate deploy && npm run build'
sudo -u auction bash -c 'cd /var/www/auction && pm2 start ecosystem.config.cjs && pm2 save'
env PATH=$PATH:/usr/bin pm2 startup systemd -u auction --hp /home/auction
```

(Run the last line's printed `sudo ...` command if pm2 shows one, so the app starts after a reboot.)

## 6. Web address + HTTPS

```bash
cp /root/nginx-auction.conf /etc/nginx/sites-available/auction
sed -i 's/YOUR_DOMAIN/your-domain.com/' /etc/nginx/sites-available/auction
ln -s /etc/nginx/sites-available/auction /etc/nginx/sites-enabled/auction
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
certbot --nginx -d your-domain.com        # free HTTPS certificate; choose "redirect"
```

Open `https://your-domain.com/admin`, log in with the username in `.env` and your new password.
TV screen: `https://your-domain.com/auction/live` (click once for full screen).

No domain yet? Skip certbot, put `INSECURE_COOKIES=1` in `.env`, run `sudo -u auction pm2 restart auction`, and use `http://YOUR_IP/admin`. Add a domain and remove that line before the real auction.

## Checks after it is live

1. Admin login works; Players tab shows 79 players with photos.
2. Open the TV page on another device; place a bid in admin and watch the TV update.
3. `pm2 status` (as user `auction`: `sudo -u auction pm2 status`) shows `auction` online.

## Updating later

On your PC run `deploy\pack.ps1` again and copy the files. On the server:
`tar -xzf /root/auction-code.tar.gz -C /var/www/auction`, then `npm ci && npx prisma migrate deploy && npm run build`, then `pm2 restart auction`.
Do NOT reload `auction-db.sql` after the real auction started: it would overwrite live data.

## Backups (do this before the auction day)

```bash
sudo -u postgres pg_dump auction > /root/auction-backup-$(date +%F-%H%M).sql
```

Also enable weekly **VPS snapshots/backups** in hPanel.

## Troubleshooting

- **502 Bad Gateway:** app not running: `sudo -u auction pm2 logs auction`.
- **Login loops back to the login page:** you are on plain http without `INSECURE_COOKIES=1`, or the domain isn't set up for https.
- **Photos missing:** check `/var/www/auction-uploads` has the files and `UPLOAD_DIR` is set in `.env`.
- **TV doesn't update live:** nginx config must be the one provided (it turns off buffering for `/api/public/stream`).
