# Respaldo completo del sistema: base de datos relacional (PostgreSQL), catalogo/bot (MongoDB),
# e imagenes de productos.
#
# Uso (desde la raiz del proyecto):  powershell -ExecutionPolicy Bypass -File scripts\respaldo.ps1
# Opciones:  -Destino .\respaldos   -Conservar 14   (dias que se guardan los respaldos viejos)
# Programalo a diario con el Programador de tareas de Windows. Guarda tambien una copia FUERA de este equipo.
param(
  [string]$Destino = ".\respaldos",
  [int]$Conservar = 14
)
$ErrorActionPreference = 'Stop'

function Contenedor-Activo($nombre) { (docker ps --filter "name=^$nombre$" --format "{{.Names}}") -eq $nombre }
foreach ($c in 'pasteleria_postgres', 'pasteleria_mongo') {
  if (-not (Contenedor-Activo $c)) { throw "El contenedor $c no esta en marcha: no se puede respaldar." }
}

$sello = Get-Date -Format 'yyyy-MM-dd_HHmmss'
$carpeta = Join-Path $Destino $sello
New-Item -ItemType Directory -Path $carpeta -Force | Out-Null
"Respaldo en: $carpeta"

# 1) PostgreSQL (formato comprimido de pg_dump). Se escribe dentro del contenedor y se copia, para no corromper binarios.
docker exec pasteleria_postgres sh -c "pg_dump -U pasteleria_admin -d pasteleria_erp_db -Fc -f /tmp/pasteleria.dump"
docker cp pasteleria_postgres:/tmp/pasteleria.dump (Join-Path $carpeta "postgres.dump") | Out-Null
docker exec pasteleria_postgres rm -f /tmp/pasteleria.dump
"  [OK] PostgreSQL"

# 2) MongoDB (catalogo, resenas, encuestas del bot)
docker exec pasteleria_mongo sh -c "mongodump --db pasteleria_cqrs_db --archive=/tmp/mongo.archive --gzip --quiet"
docker cp pasteleria_mongo:/tmp/mongo.archive (Join-Path $carpeta "mongo.archive.gz") | Out-Null
docker exec pasteleria_mongo rm -f /tmp/mongo.archive
"  [OK] MongoDB"

# 3) Archivos: imagenes de productos
if (Contenedor-Activo 'pasteleria_inventario') { docker cp pasteleria_inventario:/app/static (Join-Path $carpeta "imagenes") 2>$null | Out-Null; "  [OK] Imagenes de productos" }

# Verificacion basica: que el volcado de Postgres sea legible
docker cp (Join-Path $carpeta "postgres.dump") pasteleria_postgres:/tmp/verificar.dump | Out-Null
$tablas = docker exec pasteleria_postgres sh -c "pg_restore -l /tmp/verificar.dump | grep -c 'TABLE DATA'"
docker exec pasteleria_postgres rm -f /tmp/verificar.dump
"  Verificacion: el volcado contiene datos de $tablas tablas"

# Retencion: borra respaldos mas viejos que -Conservar dias
Get-ChildItem -Path $Destino -Directory | Where-Object { $_.CreationTime -lt (Get-Date).AddDays(-$Conservar) } | ForEach-Object {
  Remove-Item -Recurse -Force $_.FullName; "  Borrado respaldo viejo: $($_.Name)"
}
$mb = [math]::Round(((Get-ChildItem $carpeta -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 2)
"Listo. Tamano del respaldo: $mb MB"
