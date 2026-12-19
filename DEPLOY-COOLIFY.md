# Deploying the auction as project `yauction` on your Hostinger VPS (Coolify)

VPS: **KVM 4 · 82.29.165.177** (`srv1598583.hstgr.cloud`). Nothing deploys until you click Deploy.
The app is built from a private GitHub repo by Coolify using the `Dockerfile` in this project.

## 1. Put the code on GitHub (private repo)

1. On github.com create a **private** repository, e.g. `yauction` (empty, no README).
2. In `D:\auction` commit and push (I only do this for you if you tell me to):
   ```powershell
   git add -A
   git commit -m "Auction app"
   git branch -M main
   git remote add origin https://github.com/YOUR_USER/yauction.git
   git push -u origin main
   ```
   Passwords, `.env`, photos and the database dump are git-ignored, so none of them are uploaded.

## 2. Pack your data (on your PC)

```powershell
powershell -File deploy\pack.ps1
```

Copy the data to the VPS (asks for the VPS root password from hPanel):

```powershell
scp deploy-bundle\auction-db.sql deploy-bundle\auction-uploads.tar.gz root@82.29.165.177:/root/
```

## 3. Make the admin password and secret (on your PC)

```powershell
node scripts\make-admin-hash.mjs "choose-a-long-new-password"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Keep both outputs for step 6.

## 4. Coolify: project + database

1. Open Coolify (`http://82.29.165.177:8000`), **Projects → + Add**, name it **yauction**, open *production*.
2. **+ New → Database → PostgreSQL** (version 17 or the newest), name `yauction-db`, **Start**.
3. On the database page note: **username, password, database name** and the **internal URL** (`postgres://…@<uuid>:5432/…`).

## 5. Load your data into the database (before the first deploy)

On the VPS (hPanel → VPS → Browser terminal, or `ssh root@82.29.165.177`):

```bash
docker ps --format '{{.Names}}  {{.Image}}' | grep -i postgres        # the long uuid name is your db container
docker exec -i DB_CONTAINER_NAME psql -U DB_USER -d DB_NAME < /root/auction-db.sql
mkdir -p /data/yauction-uploads && tar -xzf /root/auction-uploads.tar.gz -C /data/yauction-uploads
```

(Replace the three capitalised names with what you saw in step 4. Errors like "role postgres does not exist" are harmless.)

## 6. Coolify: the application

1. In project *yauction*: **+ New → Public Repository**, URL `https://github.com/dilipwaran1104-ctrl/auction`, branch `main` (if you later make the repo private, use *Private Repository* instead).
2. **Build Pack: Dockerfile**. **Port: 3000**. Name: `yauction`.
3. **Environment Variables** (add these 4):
   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the internal URL from step 4 (starts `postgres://`) |
   | `SESSION_SECRET` | the long random text from step 3 |
   | `ADMIN_USERNAME` | `admin` (or any name) |
   | `ADMIN_PASSWORD_HASH_B64` | the value printed after the `=` in step 3 (without quotes) |
4. **Persistent Storage → + Add → Directory/Bind mount**: Source (host) `/data/yauction-uploads`, Destination `/data/uploads`.
5. **Domains**: type `https://auction.82.29.165.177.sslip.io` (works with no domain purchase and gets free HTTPS) or your own domain pointed (A record) to `82.29.165.177`.
6. Click **Deploy**. The first build takes about 3–6 minutes; open **Logs** if it fails.

## 7. Check

- `https://<your-domain>/admin` → log in with the admin username and your new password; Players shows 79 players with photos.
- `https://<your-domain>/auction/live` on the TV (click once for full screen).
- Place a test bid and watch the TV update. Use "Withdraw bid" afterwards.

## Updating later

Push new code to GitHub, then **Redeploy** in Coolify (database changes apply automatically).
Never reload `auction-db.sql` once the real auction has started; it would overwrite live data.

## Backups

Coolify database page → **Backups → add a schedule** (and use hPanel VPS snapshots). Photos live in `/data/yauction-uploads` on the VPS.
