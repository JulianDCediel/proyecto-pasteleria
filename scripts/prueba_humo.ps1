# Prueba integrada de Pastelería ERP (contra los contenedores en marcha).
# Uso (desde la raiz del proyecto):  powershell -ExecutionPolicy Bypass -File scripts\prueba_humo.ps1
# Crea datos marcados como PRUEBA-HUMO y emite facturas reales en el sandbox de Factus.
# Requiere el .env con ADMIN_EMAIL, ADMIN_PASSWORD e INTERNAL_API_KEY.
$ProgressPreference = 'SilentlyContinue'
$GW = 'http://localhost:8000'
$script:pass = 0; $script:fail = 0
function Check($nombre, $cond, $detalle = '') {
  if ($cond) { $script:pass++; "  [OK]    $nombre" } else { $script:fail++; "  [FALLA] $nombre  $detalle" }
}
function Call($metodo, $ruta, $body = $null, $token = $null, $form = $false, $base = $GW, $extra = @{}) {
  $h = @{}; if ($token) { $h['Authorization'] = "Bearer $token" }; foreach ($k in $extra.Keys) { $h[$k] = $extra[$k] }
  $p = @{ Uri = "$base$ruta"; Method = $metodo; Headers = $h; TimeoutSec = 120; UseBasicParsing = $true }
  if ($body -ne $null) {
    if ($form) { $p.Body = $body; $p.ContentType = 'application/x-www-form-urlencoded' }
    else { $p.Body = (ConvertTo-Json -InputObject $body -Depth 10); $p.ContentType = 'application/json; charset=utf-8' }
  }
  try {
    $r = Invoke-WebRequest @p
    $d = $r.Content; try { $d = $r.Content | ConvertFrom-Json } catch { }
    return @{ code = [int]$r.StatusCode; data = $d; headers = $r.Headers }
  } catch {
    $code = 0; if ($_.Exception.Response) { $code = $_.Exception.Response.StatusCode.value__ }
    $d = $_.ErrorDetails.Message
    if ($d) { try { $d = $d | ConvertFrom-Json } catch { } } else { $d = $_.Exception.Message }
    return @{ code = $code; data = $d; headers = @{} }
  }
}
function Interno($metodo, $base, $ruta, $body = $null) { Call $metodo $ruta $body $null $false $base @{ 'X-Internal-Key' = $envv['INTERNAL_API_KEY'] } }
function Detalle($r) { if ($r.data -is [string]) { $r.data } else { ($r.data | ConvertTo-Json -Compress -Depth 5) } }

# Fechas en hora de Colombia (UTC-5). Dias de la semana como en el servidor: 0 = lunes ... 6 = domingo
function DiaLocal($dias) { (Get-Date).ToUniversalTime().AddHours(-5).Date.AddDays($dias) }
function PyDow($f) { (([int]$f.DayOfWeek) + 6) % 7 }
function ProximoDia($minDias, $permitidos, $excluir = $null) {
  for ($k = $minDias; $k -lt $minDias + 21; $k++) { $f = DiaLocal $k; if (($permitidos -contains (PyDow $f)) -and ($f -ne $excluir)) { return $f } }
}
function IsoLocal($f, $hora = '10:00') { $f.ToString('yyyy-MM-dd') + "T${hora}:00-05:00" }
Add-Type -AssemblyName System.Net.Http
function SubirArchivo($ruta, [byte[]]$bytes, $nombre, $tipo, $token) {
  $cli = New-Object System.Net.Http.HttpClient
  if ($token) { $cli.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $token) }
  $cuerpo = New-Object System.Net.Http.MultipartFormDataContent
  $parte = New-Object System.Net.Http.ByteArrayContent -ArgumentList (, $bytes)
  $parte.Headers.ContentType = New-Object System.Net.Http.Headers.MediaTypeHeaderValue($tipo)
  $cuerpo.Add($parte, 'archivo', $nombre)
  $r = $cli.PostAsync("$GW$ruta", $cuerpo).Result
  $txt = $r.Content.ReadAsStringAsync().Result
  $d = $txt; try { $d = $txt | ConvertFrom-Json } catch { }
  return @{ code = [int]$r.StatusCode; data = $d }
}
$PNG_1x1 = [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')

$envv = @{}; Get-Content .env | ForEach-Object { if ($_ -match '^([A-Z_]+)=(.*)$') { $envv[$Matches[1]] = $Matches[2] } }
$sufijo = Get-Date -Format 'HHmmss'
$cel = '3' + (Get-Random -Minimum 100000000 -Maximum 999999999); $tel57 = '57' + $cel
$doc = [string](Get-Random -Minimum 10000000 -Maximum 99999999)
$pw = 'ClaveSegura123'; $dominio = 'pasteleria-prueba.com'
# Los logins van directo al servicio de auth: el gateway limita a 20 por minuto y esta prueba hace muchos
function Login($email, $clave = $pw) { Call Post '/auth/login' @{ username = $email; password = $clave } $null $true 'http://localhost:8001' }

"== 1. Auth: sesion, roles y usuarios"
$l = Login $envv['ADMIN_EMAIL'] $envv['ADMIN_PASSWORD']
Check 'login CEO devuelve access y refresh token' ($l.code -eq 200 -and $l.data.access_token -and $l.data.refresh_token) (Detalle $l)
$T = $l.data.access_token
# Dos sucursales: el personal de tienda y cocina queda confinado a una
$suc = Call Post '/rrhh/sucursales' @{ nombre = "PRUEBA-HUMO Sede $sufijo"; ciudad = 'Bogota' } $T
Check 'crear sucursal' ($suc.code -eq 200) (Detalle $suc)
$sid = $suc.data.id
$suc2 = Call Post '/rrhh/sucursales' @{ nombre = "PRUEBA-HUMO Sede Norte $sufijo"; ciudad = 'Bogota' } $T
$sid2 = $suc2.data.id
$me = Call Get '/auth/me' $null $T
Check 'GET /auth/me' ($me.code -eq 200 -and $me.data.rol -eq 'CEO')
$rf = Call Post '/auth/refresh' @{ refresh_token = $l.data.refresh_token }
Check 'refresh token entrega un access token nuevo' ($rf.code -eq 200 -and $rf.data.access_token)
Check 'un access token NO sirve como refresh token' ((Call Post '/auth/refresh' @{ refresh_token = $T }).code -eq 401)
Check 'un refresh token NO sirve como sesion' ((Call Get '/auth/me' $null $l.data.refresh_token).code -eq 401)
Check 'login no distingue mayusculas del correo' ((Login $envv['ADMIN_EMAIL'].ToUpper() $envv['ADMIN_PASSWORD']).code -eq 200)

$ids = @{}; $tok = @{}
foreach ($rol in 'VENDEDOR', 'PASTELERA', 'CONTADOR', 'GERENTE') {
  $u = Call Post '/auth/usuarios' @{ email = "$($rol.ToLower()).$sufijo@$dominio"; password = $pw; nombre = "Prueba $rol"; rol = $rol; id_sucursal = $sid } $T
  Check "CEO crea usuario $rol" ($u.code -eq 200) (Detalle $u)
  $ids[$rol] = $u.data.id
  $tok[$rol] = (Login "$($rol.ToLower()).$sufijo@$dominio").data.access_token
}
$empl = Call Post '/auth/usuarios' @{ email = "empleada.$sufijo@$dominio"; password = $pw; nombre = 'Empleada Prueba'; rol = 'PASTELERA'; id_sucursal = $sid } $T
$empl2 = Call Post '/auth/usuarios' @{ email = "empleada2.$sufijo@$dominio"; password = $pw; nombre = 'Empleada Dos'; rol = 'VENDEDOR'; id_sucursal = $sid } $T
$tokEmpl = (Login "empleada.$sufijo@$dominio").data.access_token
$tokEmpl2 = (Login "empleada2.$sufijo@$dominio").data.access_token
$TV = $tok['VENDEDOR']; $TP = $tok['PASTELERA']; $TC = $tok['CONTADOR']; $TG = $tok['GERENTE']
Check 'contrasena debil rechazada (422)' ((Call Post '/auth/usuarios' @{ email = "debil.$sufijo@$dominio"; password = 'abcdefgh'; rol = 'VENDEDOR' } $T).code -eq 422)
Check 'GERENTE no puede crear un CEO (403)' ((Call Post '/auth/usuarios' @{ email = "ceo2.$sufijo@$dominio"; password = $pw; rol = 'CEO' } $TG).code -eq 403)
Check 'VENDEDOR no administra usuarios (403)' ((Call Get '/auth/usuarios' $null $TV).code -eq 403)
$lu = Call Get "/auth/usuarios?q=$sufijo&limit=50" $null $T
Check 'listar y buscar usuarios' ($lu.code -eq 200 -and @($lu.data).Count -ge 6) "encontrados=$(@($lu.data).Count)"
$ed = Call Put "/auth/usuarios/$($ids['VENDEDOR'])" @{ nombre = 'Vendedor Editado' } $T
Check 'CEO edita un usuario' ($ed.code -eq 200 -and $ed.data.nombre -eq 'Vendedor Editado')
Check 'GERENTE no edita a un CEO (403)' ((Call Put "/auth/usuarios/$($me.data.id)" @{ nombre = 'x' } $TG).code -eq 403)
Check 'no puedes desactivarte a ti mismo' ((Call Post "/auth/usuarios/$($me.data.id)/desactivar" $null $T).code -eq 400)
$vend2 = Call Post '/auth/usuarios' @{ email = "baja.$sufijo@$dominio"; password = $pw; rol = 'VENDEDOR'; id_sucursal = $sid } $T
$lb = Login "baja.$sufijo@$dominio"
Check 'desactivar usuario' ((Call Post "/auth/usuarios/$($vend2.data.id)/desactivar" $null $T).data.is_active -eq $false)
Check 'usuario desactivado no inicia sesion (400)' ((Login "baja.$sufijo@$dominio").code -eq 400)
Check 'usuario desactivado no renueva su token (401)' ((Call Post '/auth/refresh' @{ refresh_token = $lb.data.refresh_token }).code -eq 401)
Check 'reactivar usuario' ((Call Post "/auth/usuarios/$($vend2.data.id)/reactivar" $null $T).data.is_active -eq $true)
$r1 = Call Post '/auth/recuperar-password' @{ email = "baja.$sufijo@$dominio" }
$r2 = Call Post '/auth/recuperar-password' @{ email = "noexiste.$sufijo@$dominio" }
Check 'recuperar contrasena responde igual exista o no el correo' ($r1.code -eq 200 -and $r2.code -eq 200 -and $r1.data.message -eq $r2.data.message)
$blk = "bloqueo.$sufijo@$dominio"; $ultimo = 0
1..6 | ForEach-Object { $ultimo = (Call Post '/auth/login' @{ username = $blk; password = 'incorrecta1' } $null $true 'http://localhost:8001').code }
Check 'tras 5 intentos fallidos la cuenta se bloquea (429)' ($ultimo -eq 429) "ultimo=$ultimo"

"== 2. Sucursal e inventario"
Check 'editar sucursal' ((Call Put "/rrhh/sucursales/$sid" @{ telefono = '3000000000' } $T).data.telefono -eq '3000000000')
$ins = Call Post '/inventario/insumos' @{ nombre = "PRUEBA-HUMO Harina $sufijo"; unidad_medida = 'g'; stock_minimo = 500 } $T
Check 'crear insumo con stock minimo' ($ins.code -eq 200 -and $ins.data.stock_minimo -eq 500) (Detalle $ins)
$iid = $ins.data.id
Check 'cargar stock 1000' ((Call Put "/inventario/insumos/$iid/comprar" @{ sucursal_id = $sid; cantidad_comprada = 1000; nota = 'compra inicial' } $T).code -eq 200)
Check 'VENDEDOR no crea insumos (403)' ((Call Post '/inventario/insumos' @{ nombre = 'x'; unidad_medida = 'g' } $TV).code -eq 403)
$cat = "PRUEBA-HUMO-$sufijo"
$prod = Call Post '/inventario/productos' @{ nombre = "PRUEBA-HUMO Torta $sufijo"; descripcion = 'torta de prueba'; categoria = $cat; presentaciones = @(@{ nombre_presentacion = 'Porcion'; precio = 15000; receta = @(@{ insumo_id = $iid; cantidad_requerida = 100 }) }) } $T
Check 'crear producto con categoria, presentacion y receta' ($prod.code -eq 200 -and $prod.data.categoria -eq $cat) (Detalle $prod)
$pid_ = $prod.data.id; $presId = $prod.data.presentaciones[0].id
$nombreEsperado = "PRUEBA-HUMO Torta $sufijo - Porcion"
Check 'producto con insumo inexistente se rechaza (400)' ((Call Post '/inventario/productos' @{ nombre = 'x'; presentaciones = @(@{ nombre_presentacion = 'p'; precio = 1000; receta = @(@{ insumo_id = 99999999; cantidad_requerida = 1 }) }) } $T).code -eq 400)
Check 'listar productos con busqueda (PASTELERA)' ((Call Get "/inventario/productos?q=$sufijo" $null $TP).data.Count -eq 1)
Check 'GET producto por id' ((Call Get "/inventario/productos/$pid_" $null $TP).data.id -eq $pid_)
$up = Call Put "/inventario/presentaciones/$presId" @{ precio = 16000 } $T
Check 'editar precio de una presentacion' ($up.code -eq 200 -and $up.data.precio -eq 16000)
$c1 = Call Get "/catalogo/productos/$pid_"
Check 'el catalogo publico refleja el precio nuevo' ($c1.code -eq 200 -and $c1.data.presentaciones[0].precio -eq 16000 -and $c1.data.precio_min -eq 16000)
Check 'volver el precio a 15000' ((Call Put "/inventario/presentaciones/$presId" @{ precio = 15000 } $T).data.precio -eq 15000)
Check 'editar nombre/descripcion de producto' ((Call Put "/inventario/productos/$pid_" @{ descripcion = 'descripcion editada' } $T).data.descripcion -eq 'descripcion editada')
$aj = Call Post "/inventario/insumos/$iid/ajuste" @{ sucursal_id = $sid; cantidad_real = 1000; nota = 'conteo fisico' } $T
Check 'ajuste por conteo fisico (sin diferencia)' ($aj.code -eq 200)
$stk = Call Get "/inventario/stock?insumo_id=$iid" $null $TP
Check 'consultar stock por insumo' ($stk.code -eq 200 -and @($stk.data)[0].cantidad -eq 1000)

"== 3. Catalogo publico: busqueda y filtros"
$b1 = Call Get "/catalogo/productos?categoria=$cat"
Check 'filtrar por categoria' ($b1.code -eq 200 -and $b1.data.total -eq 1 -and $b1.data.items[0].id -eq $pid_) (Detalle $b1)
Check 'buscar por texto' ((Call Get "/catalogo/productos?q=$sufijo").data.total -eq 1)
Check 'filtro de precio maximo' ((Call Get "/catalogo/productos?categoria=$cat&precio_max=20000").data.total -eq 1)
Check 'filtro de precio minimo excluye' ((Call Get "/catalogo/productos?categoria=$cat&precio_min=20000").data.total -eq 0)
Check 'orden invalido rechazado (400)' ((Call Get '/catalogo/productos?orden=cualquiera').code -eq 400)
Check 'paginacion: limit=1' ((Call Get '/catalogo/productos?limit=1').data.items.Count -le 1)
Check 'lista de categorias' (@((Call Get '/catalogo/categorias').data | Where-Object { $_.categoria -eq $cat }).Count -eq 1)

"== 4. Clientes: cuenta de mostrador"
$cli = Call Post '/auth/cliente-express' @{ email = "humo.$sufijo@$dominio"; telefono = $cel; nombre = 'Cliente Prueba Humo' } $TV
Check 'VENDEDOR crea cliente express' ($cli.code -eq 200 -and $cli.data.es_fantasma) (Detalle $cli)
$cid = $cli.data.id
Check 'registrar con correo de cuenta fantasma NO la reclama (202)' ((Call Post '/auth/register' @{ email = "humo.$sufijo@$dominio"; password = $pw }).code -eq 202)
Check 'registro publico ignora el rol CEO' ((Call Post '/auth/register' @{ email = "atacante.$sufijo@$dominio"; password = $pw; rol = 'CEO' }).data.rol -eq 'CLIENTE')
$TCL = (Login "atacante.$sufijo@$dominio").data.access_token
$clienteWebId = (Call Get '/auth/me' $null $TCL).data.id

"== 5. Venta A: efectivo, factura a nombre de una persona"
$finA = (Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data
$pA = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 2; precio_unitario = 1 }); pago_inicial = @{ monto = 30000; metodo_pago = 'EFECTIVO' }; facturar_a = @{ tipo_documento = 'CC'; numero_documento = $doc; nombre = 'Maria Prueba Humo'; email = "maria.$sufijo@$dominio" }; notas = 'sin nueces' } $TV
Check 'pedido A creado' ($pA.code -eq 200) (Detalle $pA)
if ($pA.code -eq 200) {
  $A = $pA.data
  Check 'precio tomado del catalogo (total 30000, se ignoro el precio enviado)' ($A.total_a_pagar -eq 30000) "total=$($A.total_a_pagar)"
  Check 'PAGADO_TOTAL, inventario descontado y vendedor asignado' ($A.estado_pago -eq 'PAGADO_TOTAL' -and $A.inventario_descontado -and $A.vendedor_id -eq $ids['VENDEDOR'])
  Check 'factura EMITIDA con CUFE, numero, QR y URL' ($A.factura_estado -eq 'EMITIDA' -and $A.cufe -and $A.numero_factura_dian -and $A.qr_factus -and $A.factura_url) "estado=$($A.factura_estado) error=$($A.factura_error)"
  "     factura: $($A.numero_factura_dian)"
  $dA = (Call Get "/ventas/pedidos/$($A.id)/factura/detalle" $null $T).data
  Check 'la factura va a nombre del adquiriente (cedula)' ($dA.respuesta_factus.data.customer.identification -eq $doc) "id=$($dA.respuesta_factus.data.customer.identification)"
  Check 'la factura lleva el nombre real del producto y total 30000' ($dA.respuesta_factus.data.items[0].name -eq $nombreEsperado -and [double]$dA.respuesta_factus.data.totals.total -eq 30000)
  Check 'descarga PDF de la factura desde Factus' ((Call Get "/ventas/pedidos/$($A.id)/factura?formato=pdf" $null $T).data.archivo_base64.Length -gt 100)
  Check 'stock 1000 -> 800' (@((Call Get "/inventario/stock?insumo_id=$iid" $null $TP).data)[0].cantidad -eq 800)
  $kardex = Call Get "/inventario/movimientos?insumo_id=$iid&tipo=VENTA" $null $TC
  Check 'kardex registra la venta con su referencia' ($kardex.code -eq 200 -and @($kardex.data).Count -ge 1 -and @($kardex.data)[0].referencia -eq "pedido:$($A.id)")
  $finB = (Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data
  Check 'finanzas registro el ingreso con su sucursal (+30000)' (($finB.total_ingresos - $finA.total_ingresos) -eq 30000) "delta=$($finB.total_ingresos - $finA.total_ingresos)"
  $re = Interno Post 'http://localhost:8002' '/inventario/descontar-venta' @(@{ presentacion_id = $presId; cantidad = 2; sucursal_id = $sid; pedido_id = $A.id })
  Check 'descontar inventario es idempotente (reintento no descuenta dos veces)' (@($re.data.pedidos_ya_descontados) -contains $A.id -and @((Call Get "/inventario/stock?insumo_id=$iid" $null $TP).data)[0].cantidad -eq 800)
  Check 'CLIENTE ajeno no ve el pedido (403)' ((Call Get "/ventas/pedidos/$($A.id)" $null $TCL).code -eq 403)
}

"== 6. Venta B: abono, sobrepago, confirmacion repetida, cocina"
$pB = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 4 }); pago_inicial = @{ monto = 20000; metodo_pago = 'EFECTIVO' }; tipo_entrega = 'DOMICILIO'; direccion_entrega = 'Calle 1 # 2-3'; fecha_entrega_programada = (Get-Date).ToUniversalTime().AddDays(1).ToString('yyyy-MM-ddTHH:mm:ssZ') } $TV
Check 'pedido B con abono queda ABONADO, sin factura' ($pB.code -eq 200 -and $pB.data.estado_pago -eq 'ABONADO' -and -not $pB.data.cufe) (Detalle $pB)
$B = $pB.data
Check 'sobrepago rechazado (400)' ((Call Post "/ventas/pedidos/$($B.id)/confirmar-pago" @{ monto = 50000; metodo_pago = 'EFECTIVO' } $TV).code -eq 400)
Check 'metodo de pago invalido rechazado (422)' ((Call Post "/ventas/pedidos/$($B.id)/confirmar-pago" @{ monto = 1000; metodo_pago = 'BITCOIN' } $TV).code -eq 422)
$cola = Call Get "/ventas/cocina?id_sucursal=$sid" $null $TP
Check 'la cola de cocina (PASTELERA) incluye el pedido B' ($cola.code -eq 200 -and @($cola.data | Where-Object { $_.id -eq $B.id }).Count -eq 1)
Check 'CLIENTE no ve la cocina (403)' ((Call Get '/ventas/cocina' $null $TCL).code -eq 403)
Check 'PASTELERA pasa B a EN_PREPARACION' ((Call Put "/ventas/pedidos/$($B.id)/preparacion" @{ estado = 'EN_PREPARACION' } $TP).data.estado_preparacion -eq 'EN_PREPARACION')
$cp = Call Post "/ventas/pedidos/$($B.id)/confirmar-pago" @{ monto = 40000; metodo_pago = 'TRANSFERENCIA'; pago_id = "TX-$sufijo" } $TV
Check 'confirmar el saldo: PAGADO_TOTAL y factura' ($cp.code -eq 200 -and $cp.data.estado_pago -eq 'PAGADO_TOTAL' -and $cp.data.factura_estado -eq 'EMITIDA') "estado=$($cp.data.estado_pago) factura=$($cp.data.factura_estado) err=$($cp.data.factura_error)"
$cp2 = Call Post "/ventas/pedidos/$($B.id)/confirmar-pago" @{ monto = 40000; metodo_pago = 'TRANSFERENCIA'; pago_id = "TX-$sufijo" } $TV
Check 'confirmar dos veces el mismo pago_id no lo duplica' ($cp2.code -eq 200 -and @($cp2.data.pagos).Count -eq 2 -and $cp2.data.total_abonado -eq 60000) "pagos=$(@($cp2.data.pagos).Count)"
$hist = Call Get "/ventas/pedidos/$($B.id)/historial" $null $T
Check 'historial de estados guarda quien y cuando' ($hist.code -eq 200 -and @($hist.data | Where-Object { $_.valor_nuevo -eq 'EN_PREPARACION' }).Count -eq 1)
Check 'pasar a LISTO' ((Call Put "/ventas/pedidos/$($B.id)/preparacion" @{ estado = 'LISTO' } $TP).data.estado_preparacion -eq 'LISTO')
Check 'B ya no esta en la cocina' (@((Call Get "/ventas/cocina?id_sucursal=$sid" $null $TP).data | Where-Object { $_.id -eq $B.id }).Count -eq 0)

"== 7. Entrega y encuesta (sobrevive a reiniciar el bot)"
if ($pA.code -eq 200) {
  $ent = Call Post "/ventas/pedidos/$($A.id)/entregar" $null $TV
  Check 'pedido A entregado' ($ent.code -eq 200 -and $ent.data.estado_logistico -eq 'ENTREGADO') (Detalle $ent)
  Check 'entregar de nuevo es idempotente' ((Call Post "/ventas/pedidos/$($A.id)/entregar" $null $TV).code -eq 200)
  Start-Sleep -Seconds 2
  Check 'bot recibio nombre y telefono reales' ((docker logs pasteleria_bot_whatsapp --tail 60 2>&1 | Out-String) -match $tel57)
  docker restart pasteleria_bot_whatsapp | Out-Null
  for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 2; $h = Call Get '/health' $null $null $false 'http://localhost:8008'; if ($h.code -eq 200) { break } }
  Check 'bot de nuevo en linea y conectado a Mongo' ($h.code -eq 200 -and $h.data.mongo -eq $true)
  Check 'webhook: respuesta de "4" tras reiniciar el bot' ((Call Post '/bot/webhook' @{ telefono = $tel57; mensaje = '4' }).code -eq 200)
  Start-Sleep -Seconds 2
  $res = Call Get "/catalogo/productos/$pid_/resenas"
  Check 'la resena quedo guardada en el producto correcto' ($res.code -eq 200 -and @($res.data).Count -ge 1 -and @($res.data)[0].calificacion -eq 4) "resenas=$(@($res.data).Count)"
  $rs = Call Get "/catalogo/productos/$pid_/resenas/resumen"
  Check 'resumen de resenas (promedio y distribucion)' ($rs.data.total -ge 1 -and $rs.data.distribucion.'4' -ge 1)
}
Check 'resena sin sesion rechazada (401)' ((Call Post "/catalogo/productos/$pid_/resenas" @{ cliente_id = 'x'; nombre_cliente = 'Falso'; calificacion = 1 }).code -eq 401)

"== 8. Anulaciones"
$stockAntesC = @((Call Get "/inventario/stock?insumo_id=$iid" $null $TP).data)[0].cantidad
$finC0 = (Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data
$pC = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 2 }); pago_inicial = @{ monto = 30000; metodo_pago = 'EFECTIVO' } } $TV
Check 'pedido C (se anulara) facturado' ($pC.code -eq 200 -and $pC.data.factura_estado -eq 'EMITIDA') "factura=$($pC.data.factura_estado) err=$($pC.data.factura_error)"
if ($pC.code -eq 200) {
  Check 'VENDEDOR no puede anular (403)' ((Call Post "/ventas/pedidos/$($pC.data.id)/anular" @{ motivo = 'prueba' } $TV).code -eq 403)
  $anC = Call Post "/ventas/pedidos/$($pC.data.id)/anular" @{ motivo = 'Prueba de anulacion con nota credito' } $T
  Check 'anular pedido facturado: nota credito emitida en la DIAN' ($anC.code -eq 200 -and $anC.data.anulado -and $anC.data.nota_credito_numero) "codigo=$($anC.code) $(Detalle $anC)"
  if ($anC.code -eq 200) { "     nota credito: $($anC.data.nota_credito_numero)" }
  Start-Sleep -Seconds 2
  Check 'anular devolvio el inventario' (@((Call Get "/inventario/stock?insumo_id=$iid" $null $TP).data)[0].cantidad -eq $stockAntesC) "stock=$(@((Call Get "/inventario/stock?insumo_id=$iid" $null $TP).data)[0].cantidad) esperado=$stockAntesC"
  $finC1 = (Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data
  Check 'anular reverso el ingreso en finanzas' ($finC1.total_ingresos -eq $finC0.total_ingresos) "antes=$($finC0.total_ingresos) despues=$($finC1.total_ingresos)"
  Check 'no se puede pagar un pedido anulado (400)' ((Call Post "/ventas/pedidos/$($pC.data.id)/confirmar-pago" @{ monto = 1000; metodo_pago = 'EFECTIVO' } $TV).code -eq 400)
  Check 'anular de nuevo es idempotente' ((Call Post "/ventas/pedidos/$($pC.data.id)/anular" @{ motivo = 'prueba otra vez' } $T).code -eq 200)
}
$pD = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }); pago_inicial = @{ monto = 5000; metodo_pago = 'EFECTIVO' } } $TV
if ($pD.code -eq 200) {
  $anD = Call Post "/ventas/pedidos/$($pD.data.id)/anular" @{ motivo = 'Cliente desistio' } $T
  Check 'anular pedido sin factura (abono)' ($anD.code -eq 200 -and $anD.data.estado_pago -eq 'ANULADO' -and -not $anD.data.nota_credito_numero) (Detalle $anD)
}
Start-Sleep -Seconds 1
Check 'sin trabajo pendiente de sincronizacion' ((Call Post '/ventas/sincronizacion/ejecutar' $null $T).data.pendientes_restantes -eq 0)

"== 9. Validaciones de pedidos"
$base = @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }) }
Check 'la administracion debe indicar la sucursal en un pedido POS (400)' ((Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }) } $T).code -eq 400)
Check 'cantidad 0 rechazada (422)' ((Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 0 }) } $TV).code -eq 422)
Check 'pedido sin productos rechazado (422)' ((Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @() } $TV).code -eq 422)
Check 'pago mayor al total rechazado (400)' ((Call Post "/ventas/pedidos?cliente_id=$cid" ($base + @{ pago_inicial = @{ monto = 99999; metodo_pago = 'EFECTIVO' } }) $TV).code -eq 400)
Check 'domicilio sin direccion rechazado (400)' ((Call Post "/ventas/pedidos?cliente_id=$cid" ($base + @{ tipo_entrega = 'DOMICILIO' }) $TV).code -eq 400)
Check 'fecha de entrega en el pasado rechazada (400)' ((Call Post "/ventas/pedidos?cliente_id=$cid" ($base + @{ fecha_entrega_programada = '2020-01-01T10:00:00Z' }) $TV).code -eq 400)
Check 'producto inexistente rechazado (400)' ((Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = 99999999; cantidad = 1 }) } $TV).code -eq 400)
Check 'desactivar una presentacion' ((Call Put "/inventario/presentaciones/$presId" @{ activo = $false } $T).data.activo -eq $false)
Check 'presentacion inactiva no se puede vender (400)' ((Call Post "/ventas/pedidos?cliente_id=$cid" $base $TV).code -eq 400)
Check 'producto sin presentaciones activas sale del catalogo publico' ((Call Get "/catalogo/productos?categoria=$cat").data.total -eq 0 -and (Call Get "/catalogo/productos/$pid_").code -eq 404)
Check 'reactivar la presentacion' ((Call Put "/inventario/presentaciones/$presId" @{ activo = $true } $T).data.activo -eq $true)
Check 'el producto vuelve al catalogo' ((Call Get "/catalogo/productos?categoria=$cat").data.total -eq 1)
$reglas = Call Get '/ventas/reglas-pedido-web'
Check 'reglas del pedido web son publicas: minimo 3 dias' ($reglas.code -eq 200 -and $reglas.data.anticipacion_minima_dias -eq 3 -and $reglas.data.primera_fecha_disponible) (Detalle $reglas)
function Fecha($dias) { (Get-Date).ToUniversalTime().AddDays($dias).ToString('yyyy-MM-ddTHH:mm:ssZ') }
function PedidoWeb($sucursal, $fecha) {
  $b = @{ origen = 'ECOMMERCE'; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }); pago_inicial = @{ monto = 15000; metodo_pago = 'FACTUS_PAY' } }
  if ($sucursal) { $b.id_sucursal = $sucursal }; if ($fecha) { $b.fecha_entrega_programada = $fecha }
  Call Post '/ventas/pedidos' $b $TCL
}
Check 'pedido web sin fecha de entrega rechazado (400)' ((PedidoWeb $sid $null).code -eq 400)
Check 'pedido web sin sucursal rechazado (400)' ((PedidoWeb $null (Fecha 5)).code -eq 400)
$corto = PedidoWeb $sid (Fecha 1)
Check 'pedido web con menos de 3 dias de anticipacion rechazado (400)' ($corto.code -eq 400 -and (Detalle $corto) -match '3 d') (Detalle $corto)
Check 'pedido web a 2 dias rechazado (400)' ((PedidoWeb $sid (Fecha 2)).code -eq 400)
Check 'pedido web a mas de 90 dias rechazado (400)' ((PedidoWeb $sid (Fecha 200)).code -eq 400)
Check 'pedido web a una sucursal inexistente rechazado (400)' ((PedidoWeb 99999999 (Fecha 5)).code -eq 400)
$pedWeb = PedidoWeb $sid (IsoLocal (ProximoDia 4 @(0, 1, 2, 3, 4, 5)))
Check 'pedido web a 4 dias: a nombre del cliente, sucursal elegida, fecha guardada y QR pendiente' ($pedWeb.code -eq 200 -and $pedWeb.data.cliente_id -eq $clienteWebId -and $pedWeb.data.estado_pago -eq 'PENDIENTE_PAGO_QR' -and $pedWeb.data.qr_pago_url) (Detalle $pedWeb)
Check 'pedido pendiente de QR no se entrega (400)' ((Call Post "/ventas/pedidos/$($pedWeb.data.id)/entregar" $null $TV).code -eq 400)
$mp = Call Get '/ventas/mis-pedidos' $null $TCL
Check 'CLIENTE ve solo sus pedidos (mis-pedidos)' ($mp.code -eq 200 -and $mp.data.total -eq 1)

"== 10. Reportes de ventas (filtrados por la sucursal de prueba)"
$rep = Call Get "/ventas/reportes/resumen?id_sucursal=$sid" $null $TC
Check 'resumen: 2 pedidos, vendido 90000, cobrado 90000' ($rep.code -eq 200 -and $rep.data.pedidos -eq 2 -and $rep.data.vendido -eq 90000 -and $rep.data.cobrado -eq 90000 -and $rep.data.ticket_promedio -eq 45000) (Detalle $rep)
Check 'resumen cuenta los anulados aparte' ($rep.data.pedidos_anulados -eq 2)
$top = Call Get "/ventas/reportes/top-productos?id_sucursal=$sid" $null $TC
Check 'top productos: 6 unidades, 90000' ($top.code -eq 200 -and @($top.data)[0].unidades -eq 6 -and @($top.data)[0].ingresos -eq 90000) (Detalle $top)
Check 'ventas por dia' (@((Call Get "/ventas/reportes/por-dia?id_sucursal=$sid" $null $TC).data).Count -ge 1)
Check 'reportes solo para roles autorizados (403)' ((Call Get '/ventas/reportes/resumen' $null $TP).code -eq 403)
$lst = Call Get "/ventas/pedidos?id_sucursal=$sid&estado_pago=PAGADO_TOTAL&limit=1" $null $TV
Check 'listado paginado con filtros' ($lst.code -eq 200 -and $lst.data.total -eq 2 -and @($lst.data.items).Count -eq 1)
Check 'estado de sincronizacion' ((Call Get '/ventas/sincronizacion/estado' $null $T).data.pedidos_pendientes -is [int])

"== 11. Finanzas"
$fin0 = (Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data
Check 'ingresos de la sucursal = 90000 (anulados excluidos)' ($fin0.total_ingresos -eq 90000 -and $fin0.total_egresos -eq 0) (Detalle @{ data = $fin0 })
$mm = Call Post '/finanzas/movimientos' @{ tipo = 'EGRESO'; categoria = 'arriendo'; monto = 500000; descripcion = 'Arriendo de prueba'; sucursal_id = $sid } $TC
Check 'CONTADOR registra un gasto manual' ($mm.code -eq 200 -and $mm.data.categoria -eq 'ARRIENDO' -and $mm.data.usuario_id -eq $ids['CONTADOR']) (Detalle $mm)
Check 'CONTADOR no reversa (solo CEO, 403)' ((Call Post "/finanzas/movimientos/$($mm.data.id)/reversar" @{ motivo = 'prueba' } $TC).code -eq 403)
Check 'monto negativo rechazado (422)' ((Call Post '/finanzas/movimientos' @{ tipo = 'EGRESO'; categoria = 'x'; monto = -5 } $TC).code -eq 422)
$fin1 = (Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data
Check 'balance = 90000 - 500000' ($fin1.balance_neto -eq -410000) "balance=$($fin1.balance_neto)"
$pc = Call Get "/finanzas/reportes/por-categoria?sucursal_id=$sid" $null $TC
Check 'reporte por categoria' ($pc.code -eq 200 -and @($pc.data | Where-Object { $_.categoria -eq 'ARRIENDO' -and $_.total -eq 500000 }).Count -eq 1)
Check 'reporte flujo mensual' (@((Call Get "/finanzas/reportes/flujo-mensual?sucursal_id=$sid" $null $TC).data).Count -ge 1)
Check 'reporte por sucursal' (@((Call Get '/finanzas/reportes/por-sucursal' $null $TC).data | Where-Object { $_.sucursal_id -eq $sid }).Count -eq 1)
$hf = Call Get "/finanzas/historial?sucursal_id=$sid&tipo=EGRESO&limit=10" $null $TC
Check 'historial con filtros' ($hf.code -eq 200 -and @($hf.data).Count -eq 1)
$csv = Call Get "/finanzas/exportar.csv?sucursal_id=$sid" $null $TC
Check 'exportar CSV' ($csv.code -eq 200 -and ($csv.data -is [string]) -and $csv.data -match 'ARRIENDO')
$rv = Call Post "/finanzas/movimientos/$($mm.data.id)/reversar" @{ motivo = 'Era una prueba' } $T
Check 'CEO reversa el gasto sin borrarlo' ($rv.code -eq 200 -and $rv.data.reversa_de -eq $mm.data.id)
Check 'tras el reverso el gasto ya no suma' ((Call Get "/finanzas/resumen?sucursal_id=$sid" $null $T).data.total_egresos -eq 0)
Check 'el movimiento anulado sigue visible para auditoria' (@((Call Get "/finanzas/historial?sucursal_id=$sid&incluir_anuladas=true&tipo=EGRESO" $null $T).data).Count -ge 1)
Check 'reversar dos veces rechazado (400)' ((Call Post "/finanzas/movimientos/$($mm.data.id)/reversar" @{ motivo = 'otra vez' } $T).code -eq 400)
$k = "prueba-idem-$sufijo"
$i1 = Interno Post 'http://localhost:8007' '/finanzas/registrar' @{ tipo = 'INGRESO'; categoria = 'prueba'; monto = 100; clave_idempotencia = $k }
$i2 = Interno Post 'http://localhost:8007' '/finanzas/registrar' @{ tipo = 'INGRESO'; categoria = 'prueba'; monto = 100; clave_idempotencia = $k }
Check 'registrar con la misma clave devuelve el mismo movimiento' ($i1.code -eq 200 -and $i1.data.id -eq $i2.data.id)
Check 'ruta interna de finanzas sin clave (401)' ((Call Post '/finanzas/registrar' @{ tipo = 'INGRESO'; categoria = 'x'; monto = 1 } $null $false 'http://localhost:8007').code -eq 401)

"== 12. Clientes: fidelizacion y direcciones"
$pf = Call Get "/clientes/perfiles/$cid" $null $TV
Check 'puntos: 30 (A) + 60 (B); C anulado revertido = 90, nivel BRONCE' ($pf.code -eq 200 -and $pf.data.puntos_acumulados -eq 90 -and $pf.data.nivel -eq 'BRONCE' -and $pf.data.puntos_para_siguiente_nivel -eq 410) "puntos=$($pf.data.puntos_acumulados) nivel=$($pf.data.nivel)"
$cj = Call Post "/clientes/perfiles/$cid/puntos/canjear" @{ puntos = 40; nota = 'Cafe de cortesia' } $TV
Check 'canjear puntos por un premio' ($cj.code -eq 200 -and $cj.data.saldo_resultante -eq 50) (Detalle $cj)
Check 'canje sin saldo suficiente rechazado (400)' ((Call Post "/clientes/perfiles/$cid/puntos/canjear" @{ puntos = 1000; nota = 'demasiado' } $TV).code -eq 400)
Check 'ajuste manual solo CEO/GERENTE (VENDEDOR 403)' ((Call Post "/clientes/perfiles/$cid/puntos/ajuste" @{ puntos = 10; nota = 'regalo' } $TV).code -eq 403)
Check 'CEO ajusta puntos' ((Call Post "/clientes/perfiles/$cid/puntos/ajuste" @{ puntos = 10; nota = 'regalo de bienvenida' } $T).data.saldo_resultante -eq 60)
$hp = Call Get "/clientes/perfiles/$cid/puntos" $null $TV
Check 'historial de puntos (libro)' ($hp.code -eq 200 -and @($hp.data).Count -ge 5) "movimientos=$(@($hp.data).Count)"
$pi = Interno Post 'http://localhost:8006' '/clientes/internal/puntos' @{ cliente_id = $cid; pedido_id = $A.id; monto = 30000 }
Check 'acreditar puntos es idempotente por pedido' ($pi.data.ya_acreditado -eq $true -and (Call Get "/clientes/perfiles/$cid" $null $TV).data.puntos_acumulados -eq 60)
$d1 = Call Post '/clientes/mis-direcciones' @{ alias = 'Casa'; direccion = 'Calle 10 # 20-30'; ciudad = 'Bogota' } $TCL
$d2 = Call Post '/clientes/mis-direcciones' @{ alias = 'Oficina'; direccion = 'Carrera 7 # 40-10'; principal = $true } $TCL
Check 'la primera direccion es la principal, la segunda la reemplaza' ($d1.data.principal -eq $true -and $d2.data.principal -eq $true -and @((Call Get '/clientes/mis-direcciones' $null $TCL).data)[0].alias -eq 'Oficina')
Check 'borrar la principal promueve a la otra' ((Call Delete "/clientes/mis-direcciones/$($d2.data.id)" $null $TCL).code -eq 200 -and @((Call Get '/clientes/mis-direcciones' $null $TCL).data)[0].alias -eq 'Casa')
Check 'direccion ajena no se toca (404)' ((Call Put "/clientes/mis-direcciones/$($d1.data.id)" @{ alias = 'x' } $TV).code -eq 404)
Check 'directorio con busqueda y paginacion' ((Call Get '/clientes/directorio?limit=5' $null $TV).code -eq 200)

"== 13. RRHH: empleados y nomina"
Check 'empleado sin documento rechazado (422)' ((Call Post "/rrhh/empleados?user_id=$($empl.data.id)" @{ nombres = 'Ana'; apellidos = 'Sin Doc'; cargo = 'Pastelera'; salario = 1500000; tipo_contrato = 'INDEFINIDO' } $T).code -eq 422)
Check 'user_id inexistente rechazado (400)' ((Call Post '/rrhh/empleados?user_id=00000000-0000-0000-0000-000000000000' @{ nombres = 'Ana'; apellidos = 'Fantasma'; numero_documento = '99887766'; cargo = 'Pastelera'; salario = 1500000; tipo_contrato = 'INDEFINIDO' } $T).code -eq 400)
$emp = Call Post "/rrhh/empleados?user_id=$($empl.data.id)" @{ nombres = 'Maria'; apellidos = 'Prueba Humo'; numero_documento = $doc + '1'; email = "maria.empleada.$sufijo@$dominio"; cargo = 'Pastelera'; salario = 1500000; tipo_contrato = 'INDEFINIDO'; id_sucursal = $sid; fecha_ingreso = '2026-01-15' } $T
Check 'crear empleado' ($emp.code -eq 200) (Detalle $emp)
$eid = $emp.data.id
Check 'documento repetido rechazado (409)' ((Call Post "/rrhh/empleados?user_id=$($empl2.data.id)" @{ nombres = 'Otra'; apellidos = 'Persona'; numero_documento = $doc + '1'; cargo = 'Vendedora'; salario = 1500000; tipo_contrato = 'INDEFINIDO' } $T).code -eq 409)
Check 'listar y buscar empleados' (@((Call Get "/rrhh/empleados?q=Prueba%20Humo" $null $T).data).Count -ge 1)
Check 'editar empleado' ((Call Put "/rrhh/empleados/$eid" @{ cargo = 'Jefe de cocina' } $T).data.cargo -eq 'Jefe de cocina')
$calc = Call Post '/rrhh/pagos/calcular' @{ empleado_id = $eid; periodo = '2027-02' } $TC
Check 'calcular nomina: auxilio + aportes del 4% (neto 1.629.095)' ($calc.code -eq 200 -and $calc.data.auxilio_transporte -eq 249095 -and $calc.data.aporte_salud -eq 60000 -and $calc.data.aporte_pension -eq 60000 -and $calc.data.monto_neto -eq 1629095) (Detalle $calc)
$res0 = (Call Get '/rrhh/pagos/resumen/2027-02' $null $TC).data
$pg = Call Post '/rrhh/pagos' @{ empleado_id = $eid; periodo = '2027-02' } $TC
Check 'pago de nomina con valores calculados y comprobante SIM-' ($pg.code -eq 200 -and $pg.data.monto_neto -eq 1629095 -and $pg.data.numero_comprobante_dian -like 'SIM-*' -and $pg.data.cune.Length -eq 96 -and $pg.data.estado_dian -eq 'EMITIDA' -and $pg.data.registrado_finanzas) (Detalle $pg)
Check 'un solo pago por empleado y periodo (409)' ((Call Post '/rrhh/pagos' @{ empleado_id = $eid; periodo = '2027-02' } $TC).code -eq 409)
Check 'periodo invalido rechazado (400)' ((Call Post '/rrhh/pagos' @{ empleado_id = $eid; periodo = '2027-13' } $TC).code -eq 400)
Check 'VENDEDOR no registra nomina (403)' ((Call Post '/rrhh/pagos' @{ empleado_id = $eid; periodo = '2027-03' } $TV).code -eq 403)
$res1 = (Call Get '/rrhh/pagos/resumen/2027-02' $null $TC).data
Check 'resumen del periodo suma el nuevo pago' (($res1.total_neto - $res0.total_neto) -eq 1629095 -and ($res1.pagos - $res0.pagos) -eq 1)
$egr = Call Get "/finanzas/historial?sucursal_id=$sid&categoria=PAGO_NOMINA" $null $TC
Check 'el egreso de nomina llego a finanzas con la sucursal del empleado' ($egr.code -eq 200 -and @($egr.data).Count -eq 1 -and @($egr.data)[0].monto -eq 1629095)
$mis = Call Get '/rrhh/mis-pagos' $null $tokEmpl
Check 'la empleada ve sus propios pagos' ($mis.code -eq 200 -and @($mis.data).Count -eq 1)
Check 'la empleada descarga su comprobante' ((Call Get "/rrhh/pagos/$($pg.data.id)/comprobante?formato=pdf" $null $tokEmpl).code -eq 200)
Check 'otra persona no descarga comprobantes ajenos (403)' ((Call Get "/rrhh/pagos/$($pg.data.id)/comprobante?formato=pdf" $null $tokEmpl2).code -eq 403)
$cpdf = Call Get "/rrhh/pagos/$($pg.data.id)/comprobante?formato=pdf" $null $TC
$bytes = if ($cpdf.code -eq 200) { [Convert]::FromBase64String($cpdf.data.archivo_base64) } else { @() }
Check 'comprobante PDF simulado valido' ($bytes.Length -gt 100 -and [Text.Encoding]::ASCII.GetString($bytes[0..3]) -eq '%PDF')
$ret = Call Post "/rrhh/empleados/$eid/retirar" @{ motivo = 'Fin de prueba' } $T
Check 'retirar empleado conserva su historial' ($ret.code -eq 200 -and $ret.data.is_active -eq $false -and $ret.data.fecha_retiro)
Check 'no se paga a un empleado retirado (400)' ((Call Post '/rrhh/pagos' @{ empleado_id = $eid; periodo = '2027-03' } $TC).code -eq 400)
Check 'reactivar empleado' ((Call Post "/rrhh/empleados/$eid/reactivar" $null $T).data.is_active -eq $true)

"== 13b. Cada cajero solo ve su sucursal"
$vb = Call Post '/auth/usuarios' @{ email = "vendedorb.$sufijo@$dominio"; password = $pw; nombre = 'Vendedor Sede Norte'; rol = 'VENDEDOR'; id_sucursal = $sid2 } $T
$TVB = (Login "vendedorb.$sufijo@$dominio").data.access_token
Check 'vendedor de la sede norte creado y con sesion' ($vb.code -eq 200 -and $TVB) "crear=$($vb.code) sid2=$sid2 token=$([bool]$TVB) $(Detalle $vb)"
$x1 = Call Post '/auth/usuarios' @{ email = "sinsede.$sufijo@$dominio"; password = $pw; rol = 'VENDEDOR' } $T
Check 'un VENDEDOR sin sucursal no se puede crear (400)' ($x1.code -eq 400) "codigo=$($x1.code) $(Detalle $x1)"
$x2 = Call Put "/auth/usuarios/$($vb.data.id)" @{ id_sucursal = $null } $T
Check 'tampoco se puede dejar a un VENDEDOR sin sucursal editando (400)' ($x2.code -in 400, 422) "codigo=$($x2.code) $(Detalle $x2)"
if ($pA.code -eq 200) {
  Check 'otra sucursal no ve un pedido ajeno (403)' ((Call Get "/ventas/pedidos/$($A.id)" $null $TVB).code -eq 403)
  Check 'otra sucursal no cobra un pedido ajeno (403)' ((Call Post "/ventas/pedidos/$($A.id)/confirmar-pago" @{ monto = 1000; metodo_pago = 'EFECTIVO' } $TVB).code -eq 403)
  Check 'otra sucursal no entrega un pedido ajeno (403)' ((Call Post "/ventas/pedidos/$($B.id)/entregar" $null $TVB).code -eq 403)
  Check 'otra sucursal no ve la factura de un pedido ajeno (403)' ((Call Get "/ventas/pedidos/$($A.id)/factura/detalle" $null $TVB).code -eq 403)
}
$lvb = Call Get '/ventas/pedidos' $null $TVB
Check 'el listado solo trae pedidos de su sucursal' ($lvb.code -eq 200 -and $lvb.data.total -eq 0)
Check 'no puede pedir el listado de otra sucursal (403)' ((Call Get "/ventas/pedidos?id_sucursal=$sid" $null $TVB).code -eq 403)
Check 'no puede vender en otra sucursal (403)' ((Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }) } $TVB).code -eq 403)
$pvb = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }); pago_inicial = @{ monto = 5000; metodo_pago = 'EFECTIVO' } } $TVB
Check 'si no indica sucursal, se usa la suya' ($pvb.code -eq 200 -and $pvb.data.id_sucursal -eq $sid2) (Detalle $pvb)
Check 'su cocina solo muestra su sucursal' (@((Call Get "/ventas/cocina?id_sucursal=$sid" $null $TVB).data | Where-Object { $_.id_sucursal -ne $sid2 }).Count -eq 0)
$stB = Call Get '/inventario/stock' $null $TVB
Check 'el stock que ve es solo el de su sucursal' ($stB.code -eq 200 -and @($stB.data | Where-Object { $_.sucursal_id -ne $sid2 }).Count -eq 0)
Check 'no puede consultar el stock de otra sucursal (403)' ((Call Get "/inventario/stock?sucursal_id=$sid" $null $TVB).code -eq 403)
$insB = @((Call Get "/inventario/insumos?q=$sufijo" $null $TVB).data) | Where-Object { $_.id -eq $iid }
Check 'en los insumos no aparece el stock de otras sucursales (solo el de la suya)' ($insB -and @($insB.stocks | Where-Object { $_.sucursal_id -ne $sid2 }).Count -eq 0 -and @($insB.stocks | Where-Object { $_.sucursal_id -eq $sid }).Count -eq 0)
$insA = @((Call Get "/inventario/insumos?q=$sufijo" $null $TV).data) | Where-Object { $_.id -eq $iid }
Check 'su propio cajero si ve el stock de su sucursal' ($insA -and @($insA.stocks).Count -eq 1)
if ($pvb.code -eq 200) { Check 'la administracion si puede anular pedidos de cualquier sucursal' ((Call Post "/ventas/pedidos/$($pvb.data.id)/anular" @{ motivo = 'Pedido de prueba de aislamiento' } $T).data.anulado -eq $true) }

"== 13c. Herramientas del POS"
$bus = Call Get "/auth/clientes/buscar?q=$($cel.Substring(4))" $null $TV
Check 'buscar cliente por telefono (ultimos digitos)' ($bus.code -eq 200 -and @($bus.data | Where-Object { $_.id -eq $cid }).Count -eq 1) (Detalle $bus)
Check 'buscar cliente por nombre' (@((Call Get '/auth/clientes/buscar?q=Cliente%20Prueba' $null $TV).data | Where-Object { $_.id -eq $cid }).Count -ge 1)
Check 'buscar cliente por correo' (@((Call Get "/auth/clientes/buscar?q=humo.$sufijo" $null $TV).data | Where-Object { $_.id -eq $cid }).Count -eq 1)
Check 'la busqueda exige minimo 3 caracteres (422)' ((Call Get '/auth/clientes/buscar?q=ab' $null $TV).code -eq 422)
Check 'la busqueda solo devuelve datos de contacto' (-not ($bus.data[0].PSObject.Properties.Name -contains 'hashed_password'))
Check 'un CLIENTE no puede buscar clientes (403)' ((Call Get '/auth/clientes/buscar?q=prueba' $null $TCL).code -eq 403)
Check 'sin sesion no se puede buscar (401)' ((Call Get '/auth/clientes/buscar?q=prueba').code -eq 401)
$disp = Call Get '/inventario/disponibilidad' $null $TV
$mia = @($disp.data | Where-Object { $_.presentacion_id -eq $presId })
Check 'disponibilidad por sucursal para el POS (unidades segun insumos)' ($disp.code -eq 200 -and $mia.Count -eq 1 -and $mia[0].unidades_posibles -ge 0 -and $mia[0].unidades_posibles -le 8) (Detalle $disp)
Check 'la administracion debe indicar la sucursal (400)' ((Call Get '/inventario/disponibilidad' $null $T).code -eq 400)
Check 'no existe disponibilidad publica: los pedidos web son por encargo (404)' ((Call Get "/inventario/disponibilidad-publica?sucursal_id=$sid").code -eq 404)
$pub = Call Get '/rrhh/sucursales-publicas'
Check 'sucursales publicas para elegir donde recoger (sin sesion)' ($pub.code -eq 200 -and @($pub.data | Where-Object { $_.id -eq $sid }).Count -eq 1 -and @($pub.data | Where-Object { $_.id -eq $sid2 }).Count -eq 1)
Check 'las sucursales publicas no exponen datos internos' (-not ($pub.data[0].PSObject.Properties.Name -contains 'activa'))

"== 13d. Calendario de entregas (sucursal que atiende lunes a viernes, 09:00 a 17:00)"
$suc3 = Call Post '/rrhh/sucursales' @{ nombre = "PRUEBA-HUMO Sede Semana $sufijo"; ciudad = 'Bogota'; dias_atencion = '0,1,2,3,4'; hora_apertura = '09:00'; hora_cierre = '17:00' } $T
$sid3 = $suc3.data.id
Check 'crear sucursal con dias y horario de atencion' ($suc3.code -eq 200 -and $suc3.data.hora_apertura -eq '09:00') (Detalle $suc3)
Check 'un horario con apertura posterior al cierre se rechaza (422)' ((Call Post '/rrhh/sucursales' @{ nombre = 'Horario malo'; hora_apertura = '18:00'; hora_cierre = '09:00' } $T).code -eq 422)
$cerrado = ProximoDia 5 @(0, 1, 2, 3, 4)
$fest = Call Post '/rrhh/dias-no-laborables' @{ fecha = $cerrado.ToString('yyyy-MM-dd'); motivo = 'Festivo de prueba'; sucursal_id = $sid3 } $T
Check 'la administracion marca un dia no laborable' ($fest.code -eq 200) (Detalle $fest)
Check 'marcar dos veces el mismo dia se rechaza (409)' ((Call Post '/rrhh/dias-no-laborables' @{ fecha = $cerrado.ToString('yyyy-MM-dd'); motivo = 'Repetido'; sucursal_id = $sid3 } $T).code -eq 409)
Check 'un VENDEDOR no administra el calendario (403)' ((Call Post '/rrhh/dias-no-laborables' @{ fecha = $cerrado.ToString('yyyy-MM-dd'); motivo = 'Intento' } $TV).code -eq 403)
$cal = Call Get "/rrhh/sucursales-publicas/$sid3/calendario"
Check 'calendario publico: dias, horario y fechas cerradas' ($cal.code -eq 200 -and @($cal.data.dias_atencion).Count -eq 5 -and $cal.data.hora_cierre -eq '17:00' -and @($cal.data.fechas_cerradas).Count -ge 1) (Detalle $cal)
Check 'rango del calendario mayor a 180 dias rechazado (400)' ((Call Get "/rrhh/sucursales-publicas/$sid3/calendario?desde=2026-01-01&hasta=2027-12-31").code -eq 400)

$sabado = ProximoDia 5 @(5)
$habil = ProximoDia 5 @(0, 1, 2, 3, 4) $cerrado
Check 'pedido web un dia que la sucursal no atiende (sabado) rechazado (400)' ((PedidoWeb $sid3 (IsoLocal $sabado)).code -eq 400)
Check 'pedido web fuera del horario (08:00) rechazado (400)' ((PedidoWeb $sid3 (IsoLocal $habil '08:00')).code -eq 400)
Check 'pedido web despues del cierre (18:00) rechazado (400)' ((PedidoWeb $sid3 (IsoLocal $habil '18:00')).code -eq 400)
$cierre = PedidoWeb $sid3 (IsoLocal $cerrado)
Check 'pedido web un dia festivo rechazado (400) con el motivo' ($cierre.code -eq 400 -and (Detalle $cierre) -match 'Festivo de prueba') (Detalle $cierre)

"== 13e. Pedido web: pago confirmado por la pasarela (Factus Pay)"
$cel3 = '3' + (Get-Random -Minimum 100000000 -Maximum 999999999); $tel57c = '57' + $cel3
Check 'el cliente registra su telefono (para los avisos de WhatsApp)' ((Call Put '/auth/me' @{ telefono = $cel3 } $TCL).code -eq 200)
$w2 = PedidoWeb $sid3 (IsoLocal $habil '10:00')
Check 'pedido web en horario habil aceptado' ($w2.code -eq 200 -and $w2.data.estado_pago -eq 'PENDIENTE_PAGO_QR' -and $w2.data.id_sucursal -eq $sid3) (Detalle $w2)
$wid = $w2.data.id
Check 'la fecha del pedido se guarda' ([bool]$w2.data.fecha_entrega_programada)
Check 'el pedido trae el enlace de pago de Factus Pay' ([bool]$w2.data.qr_pago_url)
Check 'ya no existe la ruta para subir comprobantes (404/405)' ((SubirArchivo "/ventas/pedidos/$wid/comprobante" $PNG_1x1 'pago.png' 'image/png' $TCL).code -in 404, 405)
$reg2 = Call Post '/auth/register' @{ email = "otro.$sufijo@$dominio"; password = $pw } $null $false 'http://localhost:8001'
$tokOtro = (Login "otro.$sufijo@$dominio").data.access_token
$pan = Call Get "/ventas/panel?id_sucursal=$sid3" $null $T
Check 'el panel cuenta el pedido esperando pago' ($pan.code -eq 200 -and $pan.data.esperando_pago -ge 1) (Detalle $pan)
Check 'el panel no esta disponible para clientes (403)' ((Call Get '/ventas/panel' $null $TCL).code -eq 403)
$conf = Call Post "/ventas/pedidos/$wid/confirmar-pago" @{ monto = 15000; metodo_pago = 'FACTUS_PAY'; pago_id = "FP-$sufijo" } $T
Check 'la pasarela confirma el pago: pagado y facturado' ($conf.code -eq 200 -and $conf.data.estado_pago -eq 'PAGADO_TOTAL' -and $conf.data.factura_estado -eq 'EMITIDA') "estado=$($conf.data.estado_pago) factura=$($conf.data.factura_estado) $($conf.data.factura_error)"
Start-Sleep -Seconds 3
Check 'WhatsApp: se avisa al cliente que su pago fue recibido' ((docker logs pasteleria_bot_whatsapp --tail 120 2>&1 | Out-String) -match "Recibimos tu pago del pedido #$wid")
Check 'un pedido pagado no lo cancela el cliente (400)' ((Call Post "/ventas/pedidos/$wid/cancelar" $null $TCL).code -eq 400)
$panDespues = (Call Get "/ventas/panel?id_sucursal=$sid3" $null $T).data
Check 'tras el pago, el pedido pasa a por preparar' ($panDespues.por_preparar -eq 1)

"== 13f. Pedido web: cambiar la entrega, cancelar y expirar"
$cambio = Call Put "/ventas/pedidos/$($pedWeb.data.id)/entrega" @{ fecha_entrega_programada = (Fecha 1) } $TCL
Check 'cambiar la fecha a menos de 3 dias se rechaza (400)' ($cambio.code -eq 400)
Check 'cambiar sin enviar nada se rechaza (400)' ((Call Put "/ventas/pedidos/$($pedWeb.data.id)/entrega" @{} $TCL).code -eq 400)
Check 'pasar a domicilio sin direccion se rechaza (400)' ((Call Put "/ventas/pedidos/$($pedWeb.data.id)/entrega" @{ tipo_entrega = 'DOMICILIO' } $TCL).code -eq 400)
Check 'otro cliente no cambia un pedido ajeno (403)' ((Call Put "/ventas/pedidos/$($pedWeb.data.id)/entrega" @{ notas = 'x' } $tokOtro).code -eq 403)
$nuevaFecha = ProximoDia 6 @(0, 1, 2, 3, 4, 5)
$ok = Call Put "/ventas/pedidos/$($pedWeb.data.id)/entrega" @{ fecha_entrega_programada = (IsoLocal $nuevaFecha '11:00'); tipo_entrega = 'DOMICILIO'; direccion_entrega = 'Carrera 7 # 30-10'; notas = 'Con velas' } $TCL
Check 'el cliente cambia fecha, tipo, direccion y notas' ($ok.code -eq 200 -and $ok.data.tipo_entrega -eq 'DOMICILIO' -and $ok.data.direccion_entrega -eq 'Carrera 7 # 30-10' -and $ok.data.notas -eq 'Con velas') (Detalle $ok)
$hist = Call Get "/ventas/pedidos/$($pedWeb.data.id)/historial" $null $T
Check 'el cambio queda en el historial' (@($hist.data | Where-Object { $_.campo -eq 'entrega' }).Count -eq 1)
Check 'un VENDEDOR no cancela como cliente (403)' ((Call Post "/ventas/pedidos/$($pedWeb.data.id)/cancelar" $null $TV).code -eq 403)
$canc = Call Post "/ventas/pedidos/$($pedWeb.data.id)/cancelar" $null $TCL
Check 'el cliente cancela su pedido sin pagar' ($canc.code -eq 200 -and $canc.data.anulado -eq $true -and $canc.data.estado_pago -eq 'ANULADO') (Detalle $canc)
Check 'cancelar de nuevo es idempotente' ((Call Post "/ventas/pedidos/$($pedWeb.data.id)/cancelar" $null $TCL).code -eq 200)
Check 'un pedido cancelado no se modifica (400)' ((Call Put "/ventas/pedidos/$($pedWeb.data.id)/entrega" @{ notas = 'tarde' } $TCL).code -eq 400)
$w3 = PedidoWeb $sid3 (IsoLocal $habil '12:00')
docker exec pasteleria_postgres psql -U pasteleria_admin -d pasteleria_erp_db -c "UPDATE pedidos SET fecha_creacion = now() - interval '3 days' WHERE id = $($w3.data.id)" | Out-Null
$ej = Call Post '/ventas/sincronizacion/ejecutar' $null $T
Check 'un pedido web sin pago por 3 dias expira solo' ($ej.code -eq 200 -and $ej.data.pedidos_expirados -ge 1) (Detalle $ej)
$w3d = Call Get "/ventas/pedidos/$($w3.data.id)" $null $T
Check 'el pedido expirado queda anulado con su motivo' ($w3d.data.anulado -eq $true -and $w3d.data.motivo_anulacion -like 'Expirado*') (Detalle $w3d)

"== 13g. Recordatorio del dia antes"
$manana = IsoLocal (DiaLocal 1) '10:00'
$pRec = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 1 }); pago_inicial = @{ monto = 5000; metodo_pago = 'EFECTIVO' }; fecha_entrega_programada = $manana } $TV
Check 'pedido de mostrador con abono y entrega manana' ($pRec.code -eq 200 -and $pRec.data.estado_pago -eq 'ABONADO') (Detalle $pRec)
$e1 = Call Post '/ventas/sincronizacion/ejecutar' $null $T
Start-Sleep -Seconds 2
$logBot = docker logs pasteleria_bot_whatsapp --tail 200 2>&1 | Out-String
Check 'se envia el recordatorio por WhatsApp' ($e1.data.recordatorios_enviados -ge 1 -and $logBot -match "es la entrega de tu pedido #$($pRec.data.id)") "recordatorios=$($e1.data.recordatorios_enviados)"
Check 'el recordatorio avisa el saldo pendiente' ($logBot -match 'saldo pendiente')
$e2 = Call Post '/ventas/sincronizacion/ejecutar' $null $T
Start-Sleep -Seconds 1
$veces = ([regex]::Matches((docker logs pasteleria_bot_whatsapp --tail 300 2>&1 | Out-String), "es la entrega de tu pedido #$($pRec.data.id)")).Count
Check 'el recordatorio se envia una sola vez' ($veces -eq 1) "veces=$veces"

"== 13h. Caja del POS"
Check 'sin caja abierta, caja/actual da 404' ((Call Get '/ventas/caja/actual' $null $TV).code -eq 404)
Check 'cerrar sin haber abierto da 404' ((Call Post '/ventas/caja/cerrar' @{ efectivo_contado = 0 } $TV).code -eq 404)
$ab = Call Post '/ventas/caja/abrir' @{ base_inicial = 50000; notas = 'turno de prueba' } $TV
Check 'el cajero abre su caja con una base de 50000 en su sucursal' ($ab.code -eq 200 -and $ab.data.estado -eq 'ABIERTO' -and $ab.data.sucursal_id -eq $sid) (Detalle $ab)
Check 'no se puede abrir dos cajas a la vez (409)' ((Call Post '/ventas/caja/abrir' @{ base_inicial = 0 } $TV).code -eq 409)
$pCaja = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presId; cantidad = 3 }); pago_inicial = @{ monto = 10000; metodo_pago = 'EFECTIVO' } } $TV
$pCaja2 = Call Post "/ventas/pedidos/$($pCaja.data.id)/confirmar-pago" @{ monto = 5000; metodo_pago = 'TARJETA' } $TV
$act = Call Get '/ventas/caja/actual' $null $TV
Check 'caja/actual: vendido 15000, efectivo recibido 10000, esperado en caja 60000' ($act.code -eq 200 -and $act.data.ventas_totales -eq 15000 -and $act.data.efectivo_recibido -eq 10000 -and $act.data.efectivo_esperado_hasta_ahora -eq 60000) (Detalle $act)
Check 'el resumen separa los medios de pago' (@($act.data.por_metodo_pago | Where-Object { $_.metodo_pago -eq 'TARJETA' -and $_.total -eq 5000 }).Count -eq 1)
$tid = $ab.data.id
Check 'otro cajero no ve el turno ajeno (403)' ((Call Get "/ventas/caja/turnos/$tid" $null $tokEmpl2).code -eq 403)
$cer = Call Post '/ventas/caja/cerrar' @{ efectivo_contado = 59000; notas = 'faltan 1000' } $TV
Check 'cierre con arqueo: esperado 60000, contado 59000, diferencia -1000' ($cer.code -eq 200 -and $cer.data.turno.estado -eq 'CERRADO' -and $cer.data.turno.efectivo_esperado -eq 60000 -and $cer.data.turno.diferencia -eq -1000) (Detalle $cer)
Check 'cerrar otra vez da 404' ((Call Post '/ventas/caja/cerrar' @{ efectivo_contado = 0 } $TV).code -eq 404)
$ts = Call Get "/ventas/caja/turnos?id_sucursal=$sid" $null $TC
Check 'el CONTADOR ve los turnos de la sucursal' ($ts.code -eq 200 -and @($ts.data | Where-Object { $_.id -eq $tid }).Count -eq 1)
$mios = Call Get '/ventas/caja/turnos' $null $TV
Check 'un cajero solo ve sus propios turnos' ($mios.code -eq 200 -and @($mios.data | Where-Object { $_.usuario_id -ne $ids['VENDEDOR'] }).Count -eq 0)
Check 'una caja de un pedido anulado no cuenta como efectivo (se asume devuelto)' ((Call Post "/ventas/pedidos/$($pCaja.data.id)/anular" @{ motivo = 'Prueba de caja' } $T).data.anulado -eq $true -and (Call Get "/ventas/caja/turnos/$tid" $null $TC).data.efectivo_recibido -eq 0)

"== 13i. Plan de produccion"
$plan = Call Get "/ventas/produccion/plan?id_sucursal=$sid" $null $T
$suc1 = @($plan.data.sucursales | Where-Object { $_.id_sucursal -eq $sid })
Check 'plan de produccion de los proximos 7 dias' ($plan.code -eq 200 -and $suc1.Count -eq 1) (Detalle $plan)
if ($suc1.Count -eq 1) {
  $prodPlan = @($suc1[0].productos_totales | Where-Object { $_.presentacion_id -eq $presId })
  Check 'cuenta las porciones por preparar (pedido B de 4 + recordatorio de 1 = 5)' ($prodPlan.Count -eq 1 -and $prodPlan[0].cantidad -eq 5) "cantidad=$($prodPlan[0].cantidad)"
  $harina = @($suc1[0].insumos_totales | Where-Object { $_.insumo_id -eq $iid })
  Check 'calcula los insumos: 5 porciones x 100 g de harina = 500' ($harina.Count -eq 1 -and $harina[0].requerido -eq 500) "requerido=$($harina[0].requerido)"
  Check 'el plan se desglosa por dia, con sus pedidos' (@($suc1[0].dias).Count -ge 1 -and @($suc1[0].dias[0].pedidos).Count -ge 1)
}
Check 'la pastelera ve el plan de su sucursal' ((Call Get '/ventas/produccion/plan' $null $TP).code -eq 200)
Check 'la pastelera no ve el plan de otra sucursal (403)' ((Call Get "/ventas/produccion/plan?id_sucursal=$sid3" $null $TP).code -eq 403)
Check 'un VENDEDOR no ve el plan de produccion (403)' ((Call Get '/ventas/produccion/plan' $null $TV).code -eq 403)
Check 'rango mayor a 31 dias rechazado (400)' ((Call Get '/ventas/produccion/plan?desde=2026-01-01&hasta=2026-12-31' $null $T).code -eq 400)

"== 13j. IVA discriminado en la factura"
Check 'tarifa de IVA invalida rechazada (422)' ((Call Post '/inventario/productos' @{ nombre = 'IVA malo'; presentaciones = @(@{ nombre_presentacion = 'u'; precio = 1000; iva_porcentaje = 7 }) } $T).code -eq 422)
$prodIva = Call Post '/inventario/productos' @{ nombre = "PRUEBA-HUMO Torta con IVA $sufijo"; presentaciones = @(@{ nombre_presentacion = 'Unidad'; precio = 15000; iva_porcentaje = 19 }) } $T
Check 'producto con IVA del 19%' ($prodIva.code -eq 200 -and $prodIva.data.presentaciones[0].iva_porcentaje -eq 19) (Detalle $prodIva)
$presIva = $prodIva.data.presentaciones[0].id
$pIva = Call Post "/ventas/pedidos?cliente_id=$cid" @{ origen = 'POS'; id_sucursal = $sid; detalles = @(@{ presentacion_id = $presIva; cantidad = 3 }); pago_inicial = @{ monto = 45000; metodo_pago = 'EFECTIVO' } } $T
Check 'pedido con IVA: total 45000 (el precio ya lo incluye) y factura emitida' ($pIva.code -eq 200 -and $pIva.data.total_a_pagar -eq 45000 -and $pIva.data.factura_estado -eq 'EMITIDA') "estado=$($pIva.data.factura_estado) error=$($pIva.data.factura_error)"
if ($pIva.code -eq 200 -and $pIva.data.factura_estado -eq 'EMITIDA') {
  $dIva = (Call Get "/ventas/pedidos/$($pIva.data.id)/factura/detalle" $null $T).data.respuesta_factus.data
  $tot = $dIva.totals
  Check 'la factura discrimina: base 37815.12 + IVA 7184.87 (+/- 1 centavo) = 45000' (([math]::Abs([double]$tot.taxable_amount - 37815.12) -le 0.011) -and ([math]::Abs([double]$tot.tax_amount - 7184.87) -le 0.011) -and ([math]::Abs([double]$tot.total - 45000) -le 0.011)) "base=$($tot.taxable_amount) iva=$($tot.tax_amount) total=$($tot.total)"
  Check 'el impuesto de la linea es IVA al 19%' ($dIva.items[0].taxes[0].tribute.code -eq '01' -and [double]$dIva.items[0].taxes[0].rates[0].rate -eq 19)
}

"== 13k. Sesiones seguras: logout y rotacion de tokens"
$AU = 'http://localhost:8001'
function RefrescarDirecto($rt) { Call Post '/auth/refresh' @{ refresh_token = $rt } $null $false $AU }
$ses = Call Post '/auth/usuarios' @{ email = "sesion.$sufijo@$dominio"; password = $pw; rol = 'VENDEDOR'; id_sucursal = $sid } $T
$l1 = Login "sesion.$sufijo@$dominio"
$r1 = RefrescarDirecto $l1.data.refresh_token
Check 'refresh entrega un par de tokens nuevo' ($r1.code -eq 200 -and $r1.data.refresh_token -and $r1.data.refresh_token -ne $l1.data.refresh_token)
$r1b = RefrescarDirecto $l1.data.refresh_token
Check 'un refresh token ya usado se rechaza (uso unico)' ($r1b.code -eq 401)
Check 'reusar uno viejo cierra tambien la sesion nueva (senal de robo)' ((RefrescarDirecto $r1.data.refresh_token).code -eq 401)
$l2 = Login "sesion.$sufijo@$dominio"
Check 'logout invalida el refresh token' ((Call Post '/auth/logout' @{ refresh_token = $l2.data.refresh_token } $null $false $AU).code -eq 200 -and (RefrescarDirecto $l2.data.refresh_token).code -eq 401)
Check 'logout con un token invalido no falla' ((Call Post '/auth/logout' @{ refresh_token = 'basura' } $null $false $AU).code -eq 200)
$l3 = Login "sesion.$sufijo@$dominio"; $l4 = Login "sesion.$sufijo@$dominio"
$todas = Call Post '/auth/logout-todas' $null $l3.data.access_token $false $AU
Check 'cerrar la sesion en todos los dispositivos' ($todas.code -eq 200 -and $todas.data.sesiones_cerradas -ge 2 -and (RefrescarDirecto $l4.data.refresh_token).code -eq 401)
$l5 = Login "sesion.$sufijo@$dominio"
$nueva = 'OtraClave456'
Check 'cambiar la contrasena exige la actual' ((Call Post '/auth/cambiar-password' @{ password_actual = 'incorrecta1'; password_nueva = $nueva } $l5.data.access_token $false $AU).code -eq 400)
Check 'cambiar la contrasena cierra las demas sesiones' ((Call Post '/auth/cambiar-password' @{ password_actual = $pw; password_nueva = $nueva } $l5.data.access_token $false $AU).code -eq 200 -and (RefrescarDirecto $l5.data.refresh_token).code -eq 401)
Check 'con la contrasena nueva se vuelve a entrar' ((Login "sesion.$sufijo@$dominio" $nueva).code -eq 200)

"== 14. Gateway"
$hs = Call Get '/health/servicios'
Check 'salud de todos los servicios' ($hs.code -eq 200 -and $hs.data.estado -eq 'ok')
Check 'rutas internas no se exponen (404)' ((Call Get "/inventario/presentaciones/$presId/info" $null $T).code -eq 404 -and (Call Post '/finanzas/registrar' @{ tipo = 'INGRESO'; categoria = 'x'; monto = 1 } $T).code -eq 404 -and (Call Get "/auth/internal/usuarios/$cid" $null $T).code -eq 404)
$xr = Call Get '/health'
Check 'cada respuesta trae X-Request-ID' ([bool]$xr.headers['X-Request-ID'])
Check 'imagenes de productos se sirven por el gateway (ruta /static)' ((Call Get '/static/no-existe.png').code -eq 404)
$limitado = $false
1..30 | ForEach-Object { if (-not $limitado) { $x = Call Post '/auth/login' @{ username = "limite.$sufijo@$dominio"; password = 'incorrecta1' } $null $true; if ($x.code -eq 429) { $limitado = $true } } }
Check 'el gateway limita los intentos de login por IP (429)' $limitado

"`nRESULTADO: $script:pass OK, $script:fail con falla"
