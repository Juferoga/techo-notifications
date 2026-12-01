# techo-notifications

Integración de Techo, una plataforma de arriendos para estudiantes. Consume los eventos de la cola de notificaciones y avisa por correo (SMTP) y por Telegram, a través de `POST /messages` del bot. El nombre y el correo de cada persona salen de lldap. Por HTTP, en el puerto 8302, solo expone `GET /health` y `GET /metrics` ([openapi/openapi.yaml](openapi/openapi.yaml)).

Node 22, Express, AWS SDK para SQS, nodemailer, node-postgres y cockatiel.

| Evento | Quién recibe el aviso |
| --- | --- |
| `lease.created`, `payment.registered`, `maintenance.closed` | inquilino y propietario |
| `invoice.issued`, `invoice.overdue`, `rent.reminder-due`, `receipt.ready` | inquilino |
| `maintenance.created` | propietario |
| `maintenance.assigned` | técnico e inquilino |

## Cómo se corre

Necesita la cola con su DLQ, Postgres con la tabla `notifications.processed_events` (la crea `techo-db`), lldap, un servidor SMTP y el bot. En local lo levanta el Compose del proyecto. Para construir la imagen:

```sh
docker build -t techo/notifications:dev .
```

Las variables están en [.env.example](.env.example), con valores de juguete.

- `SQS_ENDPOINT` solo se define en local, igual que `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY`.
- `SMTP_USER` y `SMTP_PASSWORD` son opcionales y van juntas. Si las defines, la conexión exige TLS: directo en el puerto 465 y con STARTTLS en los demás. Quedan vacías con Mailpit.

## Cómo se prueba

```sh
docker build --target test .
```

La etapa usa `node:test` con dobles y falla si una prueba falla o si la cobertura de líneas, ramas o funciones baja de 80 %.

Si cambias las dependencias en `package.json`, genera de nuevo el lockfile:

```sh
docker build --target lock --output type=local,dest=. .
```

## Qué pasa cuando algo falla

El mensaje solo se borra de la cola cuando todas sus entregas quedaron resueltas.

| Caso | Resultado |
| --- | --- |
| Falla lldap, SMTP o el bot | Hasta 3 intentos ante fallos transitorios. Si no basta, el mensaje queda en la cola |
| Falla la base | No hay reintento en el proceso y el mensaje queda en la cola. Si la base no responde al comienzo, no se envía nada |
| Mensaje ilegible, tipo o versión desconocidos o campos inválidos | No se borra y termina en la DLQ |
| El servidor SMTP rechaza una dirección de forma definitiva | No se reintenta en el proceso. Las demás entregas salen y el mensaje termina en la DLQ |
| El destinatario no existe en lldap | Se omite, queda en el registro y en las métricas, y el evento se da por procesado |
| El destinatario no tiene correo | Se avisa solo por Telegram |
| El destinatario no tiene chat vinculado (`delivered` falso) | La entrega por Telegram se da por resuelta |

Cada recepción oculta el mensaje 60 segundos, sin importar el valor de la cola. Con `maxReceiveCount` 5, una dependencia caída unos 5 minutos basta para que sus mensajes lleguen a la DLQ. Cuando se recupere, devuélvelos a la cola de origen con el redrive.

## Entregas repetidas

Antes de enviar, el servicio busca en `processed_events` el `eventId` y un identificador por cada entrega: un UUID de versión 5 calculado con el evento, la persona y el canal. Cada vez que SMTP o el bot aceptan un envío, guarda esa marca; al final guarda el `eventId`. Por eso, si falla solo Telegram, el reintento ve la marca del correo y no lo repite, aunque el proceso se haya reiniciado o el mensaje vuelva desde la DLQ. La tabla tiene entonces una fila por evento y una por cada entrega, y nada las depura.

La entrega sigue siendo al menos una vez. Un aviso puede llegar repetido en estos casos:

- El proceso muere o la base falla después de que SMTP o el bot aceptaron el envío y antes de guardar la marca.
- SMTP o el bot aceptan el envío, pero su respuesta se pierde o llega tarde. Esto incluye el reintento inmediato. `POST /messages` no recibe una llave de idempotencia. El `Message-ID` del correo se repite entre intentos, pero no garantiza que se descarte la copia.
- Hay más de una instancia y atender un mensaje tarda más de 60 segundos, de modo que otra lo recibe mientras tanto.

## Observabilidad

Los registros salen por la salida estándar, una línea JSON por registro; los de un evento llevan `eventId`, `requestId` y `traceId`. No incluyen correos ni el texto de los mensajes.

Cada petición HTTP deja una línea con `requestId`, `method`, `route`, `status` y `durationMs`, salvo las de `/health` y `/metrics`. Una ruta desconocida, incluida `/error`, responde 404 en `application/problem+json` y se registra como `unmatched`, sin la ruta pedida, la query, las cabeceras ni el cuerpo.

Métricas propias:

- `techo_notifications_messages_total{result}`: `processed`, `duplicate` o `failed`.
- `techo_notifications_deliveries_total{channel,result}`: `sent`, `not_linked`, `no_address`, `unknown_recipient` o `failed`.
- `techo_notifications_circuit_open{dependency}`: 1 mientras el circuito de `lldap`, `smtp` o `bot` no está cerrado. La serie aparece la primera vez que se abre.

Los patrones usados están en [PATRONES.md](PATRONES.md).

## Aviso académico

Proyecto académico, no es un canal oficial de la Universidad Distrital. Todos los correos y mensajes que envía el servicio terminan con ese aviso. Los datos de ejemplo son falsos.

## Licencia

El código y el contenido propio de este repo se publican bajo la [GNU General Public License, versión 2](LICENSE), sin versiones posteriores (SPDX `GPL-2.0-only`). Las dependencias conservan sus propias licencias.
