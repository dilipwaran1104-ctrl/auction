# Run on your PC (PowerShell) from D:\auction:   powershell -File deploy\pack.ps1
# Creates D:\auction\deploy-bundle with: code, database dump, photos. No passwords or .env inside.
$ErrorActionPreference = "Stop"
$out = Join-Path (Get-Location) "deploy-bundle"
New-Item -ItemType Directory -Force $out | Out-Null
Write-Host "1/3 packing code..."
& "C:\Windows\System32\tar.exe" -czf "$out\auction-code.tar.gz" --exclude=node_modules --exclude=.next --exclude=uploads --exclude=player-photos --exclude=deploy-bundle --exclude=auction-sheet --exclude=".env*" --exclude=".admin-dev-login.txt" --exclude=.claude --exclude=tsconfig.tsbuildinfo --exclude=".git" .
Write-Host "2/3 exporting database..."
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -U postgres -h localhost --no-owner --no-acl -f "$out\auction-db.sql" auction
# make the dump loadable by older PostgreSQL / psql versions (Coolify may offer 16 or 17)
$clean = Get-Content "$out\auction-db.sql" | Where-Object { $_ -notmatch "^\\(un)?restrict " -and $_ -notmatch "^SET transaction_timeout" }
[System.IO.File]::WriteAllText("$out\auction-db.sql", (($clean -join "`n") + "`n"), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "3/3 packing photos (only the ones the database uses)..."
node deploy\pack-uploads.cjs
& "C:\Windows\System32\tar.exe" -czf "$out\auction-uploads.tar.gz" -C "$out\uploads-used" .
Remove-Item -Recurse -Force "$out\uploads-used"
Get-ChildItem $out | Select-Object Name, @{n="MB";e={[math]::Round($_.Length/1MB,1)}}
