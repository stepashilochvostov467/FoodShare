$ErrorActionPreference = 'Stop'

$projectRoot = $PSScriptRoot
$siteDir = Join-Path $projectRoot 'site'
$pgBin = 'C:\Program Files\PostgreSQL\15\bin'
$initdb = Join-Path $pgBin 'initdb.exe'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$createdb = Join-Path $pgBin 'createdb.exe'
$psql = Join-Path $pgBin 'psql.exe'
$clusterDir = Join-Path $siteDir '.local-postgres-data'
$envPath = Join-Path $siteDir '.env'
$port = 5433

if (-not (Test-Path -LiteralPath $initdb)) {
    throw "PostgreSQL 15 tools were not found at $pgBin. Install PostgreSQL 15 first."
}

if (-not (Test-Path -LiteralPath $envPath)) {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $password = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    $databaseUrl = "postgresql://foodshare:$password@127.0.0.1:$port/foodshare?schema=public"
    [System.IO.File]::WriteAllText($envPath, "DATABASE_URL=`"$databaseUrl`"`n", [System.Text.UTF8Encoding]::new($false))
} else {
    $envContents = [System.IO.File]::ReadAllText($envPath)
    if ($envContents -notmatch 'DATABASE_URL="postgresql://foodshare:([^@]+)@127\.0\.0\.1:5433/foodshare\?schema=public"') {
        throw 'site/.env does not contain the expected local FoodShare database URL.'
    }
    $password = $Matches[1]
    $databaseUrl = "postgresql://foodshare:$password@127.0.0.1:$port/foodshare?schema=public"
}

if (-not (Test-Path -LiteralPath (Join-Path $clusterDir 'PG_VERSION'))) {
    $passwordFile = Join-Path $siteDir '.pg-bootstrap-password'
    [System.IO.File]::WriteAllText($passwordFile, $password, [System.Text.Encoding]::ASCII)
    try {
        & $initdb -D $clusterDir -U foodshare "--pwfile=$passwordFile" --encoding=UTF8 --auth-local=scram-sha-256 --auth-host=scram-sha-256
        if ($LASTEXITCODE -ne 0) { throw "PostgreSQL initialization failed with exit code $LASTEXITCODE." }
    } finally {
        Remove-Item -LiteralPath $passwordFile -Force -ErrorAction SilentlyContinue
    }
}

& $pgCtl -D $clusterDir status | Out-Null
if ($LASTEXITCODE -ne 0) {
    & $pgCtl -D $clusterDir -l (Join-Path $clusterDir 'server.log') -o "-h 127.0.0.1 -p $port" start
    if ($LASTEXITCODE -ne 0) { throw 'Could not start the local FoodShare PostgreSQL server.' }
}

$env:PGPASSWORD = $password
try {
    $databaseExists = & $psql -h 127.0.0.1 -p $port -U foodshare -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'foodshare'"
    if ($LASTEXITCODE -ne 0) { throw 'Could not check the FoodShare database.' }
    if (-not $databaseExists -or $databaseExists.Trim() -ne '1') {
        & $createdb -h 127.0.0.1 -p $port -U foodshare foodshare
        if ($LASTEXITCODE -ne 0) { throw 'Could not create the FoodShare database.' }
    }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

Push-Location $siteDir
try {
    if (-not (Test-Path -LiteralPath (Join-Path $siteDir 'node_modules'))) {
        npm ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    }
    npx prisma generate
    if ($LASTEXITCODE -ne 0) { throw 'Prisma client generation failed.' }
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Database migrations failed.' }
    node --env-file=.env prisma/admin.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Administrator account setup failed.' }
    node --env-file=.env prisma/showcase.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Starting data setup failed.' }
} finally {
    Pop-Location
}

Write-Host 'FoodShare is ready. Start it with: cd site; npm run dev'
