#!/bin/bash
B=http://localhost:5678/webhook/growthia-poc-001; T=$(cat /home/claude/n8n-poc/secrets/webhook_poc.token)
RUN=$(date +%H%M%S)
call(){ # $1=nombre $2=headers-mode $3=body
  echo "### $1"; echo "Solicitud: $3"
  if [ "$2" = ok ]; then H=(-H "X-GrowthIA-Token: $T"); elif [ "$2" = bad ]; then H=(-H "X-GrowthIA-Token: token-incorrecto"); else H=(); fi
  curl -s -w "\nHTTP %{http_code}\n" -X POST $B "${H[@]}" -H 'Content-Type: application/json' -d "$3"; echo; }
OK="{\"request_id\":\"POC-$RUN-A\",\"cliente_ficticio\":\"ACME-DEMO\",\"tarea\":\"resumen_ventas\",\"moneda\":\"CLP\",\"items\":[{\"sku\":\"A-001\",\"cantidad\":3,\"precio_unitario\":1500},{\"sku\":\"B-002\",\"cantidad\":1,\"precio_unitario\":9990},{\"sku\":\"C-003\",\"cantidad\":10,\"precio_unitario\":250}]}"
call "T1 Instrucción válida" ok "$OK"
call "T2 Reenvío del mismo request_id (duplicado)" ok "$OK"
call "T3 Mismos datos, otro request_id (determinismo: misma huella)" ok "${OK/POC-$RUN-A/POC-$RUN-B}"
call "T4 Entrada inválida (campos faltantes, tipos erróneos y campo extra)" ok "{\"request_id\":\"POC-$RUN-C\",\"tarea\":\"borrar_todo\",\"moneda\":\"EUR\",\"items\":[{\"sku\":\"a 1\",\"cantidad\":-2,\"precio_unitario\":\"gratis\"}],\"ejecutar_ia\":true}"
call "T5 Error en el procesamiento (simulado)" ok "{\"request_id\":\"POC-$RUN-D\",\"tarea\":\"resumen_ventas\",\"moneda\":\"USD\",\"items\":[{\"sku\":\"X-1\",\"cantidad\":1,\"precio_unitario\":10}],\"simular_error\":true}"
call "T6 Sin token de autenticación" none "$OK"
call "T7 Token incorrecto" bad "$OK"
