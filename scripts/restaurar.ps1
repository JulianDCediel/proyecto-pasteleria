# Restaura un respaldo hecho con respaldo.ps1.  ATENCION: REEMPLAZA los datos actuales de PostgreSQL y MongoDB.
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\restaurar.ps1 -Carpeta .\respaldos\2026-10-14_120000 -Confirmar
# Sin -Confirmar no hace nada (solo muestra que restauraria).
param(
  [Parameter(Mandatory = $true)][string]$Carpeta,
  [switch]$Confirmar
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path (Join-Path $Carpeta "postgres.dump"))) { throw "No encuentro postgres.dump en $Carpeta" }
$tiene_mongo = Test-Path (Join-Path $Carpeta "mongo.archive.gz")

"Se restauraria desde: $Carpeta"
"  - PostgreSQL: SI (se reemplazan las tablas existentes)"
"  - MongoDB:    $(if ($tiene_mongo) { 'SI (se reemplazan las colecciones existentes)' } else { 'no hay archivo en este respaldo' })"
if (-not $Confirmar) { "`nNo se hizo ningun cambio. Repite el comando con -Confirmar para restaurar de verdad."; return }

# Los servicios que escriben en la base se detienen para que nadie modifique datos durante la restauracion
$servicios = 'pasteleria_gateway', 'pasteleria_ventas', 'pasteleria_inventario', 'pasteleria_rrhh', 'pasteleria_finanzas', 'pasteleria_clientes', 'pasteleria_auth_service', 'pasteleria_catalogo_web', 'pasteleria_bot_whatsapp'
docker stop $servicios | Out-Null
try {
  docker cp (Join-Path $Carpeta "postgres.dump") pasteleria_postgres:/tmp/restaurar.dump | Out-Null
  docker exec pasteleria_postgres sh -c "pg_restore -U pasteleria_admin -d pasteleria_erp_db --clean --if-exists --no-owner /tmp/restaurar.dump"
  docker exec pasteleria_postgres rm -f /tmp/restaurar.dump
  "  [OK] PostgreSQL restaurado"
  if ($tiene_mongo) {
    docker cp (Join-Path $Carpeta "mongo.archive.gz") pasteleria_mongo:/tmp/restaurar.archive | Out-Null
    docker exec pasteleria_mongo sh -c "mongorestore --archive=/tmp/restaurar.archive --gzip --drop --quiet"
    docker exec pasteleria_mongo rm -f /tmp/restaurar.archive
    "  [OK] MongoDB restaurado"
  }
  foreach ($d in @(,@('imagenes', 'pasteleria_inventario', '/app/static'))) {
    $origen = Join-Path $Carpeta $d[0]
    if (Test-Path $origen) { docker cp "$origen/." "$($d[1]):$($d[2])" | Out-Null; "  [OK] $($d[0])" }
  }
}
finally {
  docker start $servicios | Out-Null
  "Servicios encendidos de nuevo."
}
