# CampañaPro Web · Guía paso a paso

App de campaña que se instala en cualquier celular (Android o iPhone) desde un enlace. Está configurada para **Javier Ocampo López · Alcaldía de La Virginia · elecciones del 31 de octubre de 2027**, pero todo se cambia en **Ajustes** (nombre, foto, colores, municipio, meta), así que sirve para cualquier candidato.

## 1. Qué trae la app

| Botón | Para qué sirve |
|---|---|
| Votantes | Registro con autorización de datos (Ley 1581). Barrio, puesto, mesa, líder, qué tan seguro es el voto, si necesita transporte. |
| Líderes | Quién responde por cada zona, votos que promete y cuántos ha registrado de verdad. |
| Barrios y veredas | Meta de votos por zona y necesidades. |
| Agenda y eventos | Reuniones, visitas, caravanas. Botón para pasarlas a Google Calendar. |
| Tareas y compromisos | Responsable, fecha límite, alerta roja si se atrasan. |
| Mensajes WhatsApp | Plantillas listas (invitación, cumpleaños, recordatorio para votar…). Se envían con un toque. |
| Propuestas | Los 10 temas del programa de gobierno. Hay que escribir cada propuesta. |
| Peticiones | Lo que pide la gente por barrio y tema. |
| Día de elecciones | Mesas y testigos, transporte, conteo rápido con el E-14 y lista de chequeo. |
| Tablero | Gráficas: avance a la meta, votos por barrio, líderes, encuestas, peticiones. |
| Encuestas | Registro de sondeos y su tendencia. |
| Redes y publicidad | Calendario de publicaciones. |
| Finanzas | Ingresos, gastos, saldo y alerta del tope legal (Cuentas Claras). Solo la ve el gerente. |
| Capacitación | Guías cortas: registrar votantes, casa a casa, testigo electoral, redes. |
| Equipo | Personas y roles (cuando se conecta la nube). |

Cada lista tiene buscador, filtro por barrio y botón para **descargar a Excel**.

## 2. Instalarla en el celular

**Android:** abre el enlace en Chrome › toca los tres puntos ⋮ › **Instalar aplicación**.
**iPhone:** abre el enlace en Safari › botón Compartir › **Agregar a inicio**.

## 3. Primeros pasos (gerente)

1. Entra a **Ajustes** (engranaje arriba a la derecha).
2. Toca **Subir foto oficial del candidato** y escoge una foto de buena calidad que te dé la campaña.
3. Escribe la **meta de votos** y el **tope de gastos** que fije el CNE para el municipio.
4. Revisa el **lema** (viene uno de ejemplo: “Unidos por La Virginia”; cámbialo por el oficial).
5. Carga los barrios y veredas en **Barrios y veredas**.
6. Escribe las propuestas en **Propuestas**.

Sin nube, todo queda guardado **solo en ese celular**. Usa **Ajustes › Descargar copia** de vez en cuando.

## 4. Conectar al equipo (nube gratis con Firebase)

Se hace una sola vez, desde un computador, unos 15 minutos.

1. Entra a **console.firebase.google.com** › **Crear proyecto** (nombre: CampanaPro).
2. **Authentication** › Comenzar › **Google** › Habilitar › Guardar.
3. En Authentication › **Configuración › Dominios autorizados** › agrega el dominio donde está publicada la app.
4. **Firestore Database** › Crear base de datos › ubicación **southamerica-east1** › modo producción.
5. Pestaña **Reglas** › borra todo y pega el archivo **firestore.rules** que viene con la app › **Publicar**.
6. Engranaje ⚙️ › **Configuración del proyecto** › en “Tus apps” toca **</>** (Web) › registra la app › copia el bloque **firebaseConfig**.
7. En la app: **Ajustes › Equipo en la nube** › pega ese bloque › **Conectar** › **Entrar con Google** › **Crear el equipo**.
8. La app te da un **código de 6 letras**. Toca **Invitar por WhatsApp**.
9. Cada integrante abre el enlace de invitación que le llega por WhatsApp y toca **Entrar con Google**. Queda unido al equipo solo, sin pegar nada.
10. En **Equipo** le asignas a cada uno su rol y su zona. Dale el rol **Administrador** a la segunda persona de confianza.

### Dar acceso a los líderes para que registren sus votantes
1. En **Líderes**, crea o edita al líder y escribe su **correo Gmail** y su celular.
2. Toca **📲 Dar acceso a la app**. Se abre WhatsApp con un enlace especial para ese líder.
3. El líder abre el enlace, toca **Entrar con Google** con ese mismo correo y ya queda conectado como líder, sin configurar nada.
4. En su inicio verá **➕ Registrar votante** y su avance frente a los votos que prometió. Cada votante que registre queda a su nombre y solo él y los administradores lo ven.

Si el correo no coincide, entra como voluntario y el administrador lo corrige en **Equipo**.

### Decidir quién ve cada cosa
Al crear o editar una actividad, tarea, mensaje, propuesta, etc., el administrador ve el recuadro **“¿Quién puede ver esto?”** y marca los roles que la pueden ver. Si desmarca a los voluntarios, ellos no la reciben en su celular.

### Enviar por WhatsApp
Cada registro tiene el botón **📤 Compartir**, cada lista tiene **Enviar esta lista por WhatsApp**, y también se puede enviar el resumen del inicio, el tablero, el conteo del día de elecciones y las guías de capacitación. Los datos personales de los votantes no se reenvían en grupo (Ley 1581): a cada votante se le escribe directo a su WhatsApp.

### Qué ve cada rol
- **Administrador** (el candidato y una persona más, máximo 2): todo, incluidas finanzas. Asigna roles y decide quién ve cada publicación.
- **Coordinador de zona:** todo lo de su zona, menos finanzas.
- **Líder:** solo los votantes que él registró, agenda, tareas, mensajes, propuestas, peticiones y día D.
- **Voluntario / Testigo:** agenda, tareas, mensajes, propuestas y día de elecciones.

Las reglas de Firebase protegen los datos de los votantes: cada persona solo puede leer lo que su rol permite.

## 5. Sin internet
La app abre y guarda sin señal. Con la nube conectada, lo que se guarde sin internet se envía solo cuando vuelve la señal.

## 6. Cuidado legal
- Solo registrar votantes que **autoricen** el uso de sus datos (la app no deja guardar sin esa casilla).
- Todos los gastos con soporte y reportados en **Cuentas Claras**.
- Respetar las fechas de publicidad del calendario electoral de la Registraduría.
