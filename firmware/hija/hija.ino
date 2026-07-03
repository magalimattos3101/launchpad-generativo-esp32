//incluye la libreria para la conexion wifi
#include <WiFi.h>
//incluye la libreria para el servidor web
#include <WebServer.h>

//define el nombre de la red wifi
const char* ssid = "MABEDI_2.4";
//define la contrasena de la red wifi
const char* password = "M@g@li2014";
//inicializa el servidor web en el puerto ochenta
WebServer server(80);

//asigna los pines de salida para las filas de la matriz
const int pinesFilas[8] = {33, 32, 23, 19, 21, 22, 15, 0}; 
//asigna los pines de entrada para las columnas de la matriz
const int pinesCols[4] = {25, 26, 27, 13}; 

//define el pin de disparo para el sensor ultrasonico
const int trigPin = 5;
//define el pin de eco para el sensor ultrasonico
const int echoPin = 18;

//asigna los pines de control para el motor paso a paso
const int pinIN1 = 2, pinIN2 = 4, pinIN3 = 12, pinIN4 = 14;
//establece la matriz con la secuencia de pasos del motor
const int secuenciaPaso[4][4] = {{1,0,0,0},{0,1,0,0},{0,0,1,0},{0,0,0,1}};
//guarda la posicion actual dentro de la secuencia del motor
int pasoActual = 0;
//almacena el tiempo del ultimo paso dado por el motor
unsigned long ultimoTiempoPaso = 0;
//determina los milisegundos de espera entre cada paso
const int velocidadMotor = 5; 
//guarda el tiempo del ultimo cambio de estado del motor
unsigned long tiempoAnteriorMotor = 0;
//registra la fase de movimiento o pausa del motor
int estadoMotor = 0; 

//reserva la cadena de texto para el estado de la matriz
String estadoLaunchpad = "00000000000000000000000000000000";
//almacena el valor por defecto de la distancia medida
int distanciaGuardada = 100;
//guarda el tiempo de la ultima medicion de distancia
unsigned long ultimoTiempoUltrasonico = 0;
//almacena el tiempo de la ultima impresion en el monitor serie
unsigned long ultimoTiempoDebug = 0;

//configura los parametros iniciales del sistema
void setup() {
  //inicia la comunicacion por el monitor serie
  Serial.begin(115200);
  //configura las filas como salidas y las apaga
  for(int i = 0; i < 8; i++) { pinMode(pinesFilas[i], OUTPUT); digitalWrite(pinesFilas[i], HIGH); }
  //configura las columnas como entradas con resistencia pullup
  for(int i = 0; i < 4; i++) { pinMode(pinesCols[i], INPUT_PULLUP); }
  
  //configura los pines de operacion del sensor ultrasonico
  pinMode(trigPin, OUTPUT); pinMode(echoPin, INPUT);
  //configura los pines de activacion del motor como salidas
  pinMode(pinIN1, OUTPUT); pinMode(pinIN2, OUTPUT); pinMode(pinIN3, OUTPUT); pinMode(pinIN4, OUTPUT);

  //inicia la conexion con la red inalambrica
  WiFi.begin(ssid, password);
  //espera de forma continua hasta concretar la conexion wifi
  while (WiFi.status() != WL_CONNECTED) delay(500);

  //crea la ruta web para la transferencia de datos
  server.on("/datos", []() { 
    //habilita los permisos cors para el navegador web
    server.sendHeader("Access-Control-Allow-Origin", "*"); 
    //combina el estado de la matriz y la distancia en un texto
    String respuesta = estadoLaunchpad + "," + String(distanciaGuardada);
    
    //envia la respuesta consolidada en formato de texto plano
    server.send(200, "text/plain", respuesta); 
    
    //reinicia la memoria de los botones despues de concretar el envio
    estadoLaunchpad = "00000000000000000000000000000000";
  });
  
  //arranca el servidor web de la placa hila
  server.begin();
}

//mueve el motor un paso en el sentido indicado
void darPaso(int direccion) {
  //calcula el siguiente indice de la secuencia segun la direccion
  if(direccion == 1) pasoActual = (pasoActual + 1) % 4; else pasoActual = (pasoActual - 1 + 4) % 4;
  //aplica el estado logico al primer pin del motor
  digitalWrite(pinIN1, secuenciaPaso[pasoActual][0]); 
  //aplica el estado logico al segundo pin del motor
  digitalWrite(pinIN2, secuenciaPaso[pasoActual][1]);
  //aplica el estado logico al tercer pin del motor
  digitalWrite(pinIN3, secuenciaPaso[pasoActual][2]); 
  //aplica el estado logico al cuarto pin del motor
  digitalWrite(pinIN4, secuenciaPaso[pasoActual][3]);
}

//desactiva todas las bobinas del motor para evitar consumo de energia
void apagarMotor() {
  //corta la energia en los cuatro pines de activacion
  digitalWrite(pinIN1, LOW); digitalWrite(pinIN2, LOW); digitalWrite(pinIN3, LOW); digitalWrite(pinIN4, LOW);
}

//repite las instrucciones del programa continuamente
void loop() {
  //atiende las peticiones que llegan al servidor web
  server.handleClient();
  //captura el tiempo transcurrido desde el encendido de la placa
  unsigned long tiempoActual = millis();

  //inicia el contador para recorrer los treinta y dos botones
  int indiceBoton = 0;
  //recorre secuencialmente cada una de las ocho filas
  for(int r = 0; r < 8; r++) {
    //activa la fila actual poniendo su pin en bajo
    digitalWrite(pinesFilas[r], LOW); 
    
    //espera veinte microsegundos para limpiar la estatica de los cables
    delayMicroseconds(20); 

    //recorre las cuatro columnas por cada fila activa
    for(int c = 0; c < 4; c++) {
      //detecta si el boton de la interseccion esta presionado
      if(digitalRead(pinesCols[c]) == LOW) {
        //marca con un uno la posicion exacta del boton en el string
        estadoLaunchpad[indiceBoton] = '1'; 
      }
      //incrementa el indice para evaluar el siguiente boton
      indiceBoton++;
    }
    //desactiva la fila actual volviendo el pin a alto
    digitalWrite(pinesFilas[r], HIGH); 
  }

  //evalua si transcurrieron cien milisegundos para medir la distancia
  if (tiempoActual - ultimoTiempoUltrasonico >= 100) {
    //genera el pulso de disparo para el sensor ultrasonico
    digitalWrite(trigPin, LOW); delayMicroseconds(2); digitalWrite(trigPin, HIGH); delayMicroseconds(10); digitalWrite(trigPin, LOW);
    //mide el tiempo de retorno del eco con un limite de espera
    long duracion = pulseIn(echoPin, HIGH, 6000); 
    //calcula la distancia en centimetros o asigna el valor maximo por defecto
    if (duracion > 0) distanciaGuardada = duracion * 0.034 / 2; else distanciaGuardada = 100;
    //actualiza el temporizador del sensor ultrasonico
    ultimoTiempoUltrasonico = tiempoActual;
  }

  //comprueba si el motor debe estar en fase de movimiento continuo
  if (estadoMotor == 0 || estadoMotor == 2) { 
    //evalua si corresponde dar el siguiente paso segun la velocidad
    if (tiempoActual - ultimoTiempoPaso >= velocidadMotor) { 
      //ejecuta el paso en el sentido correcto y actualiza el tiempo
      darPaso(estadoMotor == 0 ? 1 : -1); ultimoTiempoPaso = tiempoActual; 
    }
    //verifica si se cumplio el minuto de movimiento continuo
    if (tiempoActual - tiempoAnteriorMotor >= 60000) { 
      //cambia el estado a pausa y apaga las bobinas del motor
      estadoMotor = (estadoMotor == 0) ? 1 : 3; tiempoAnteriorMotor = tiempoActual; apagarMotor(); 
    }
  //evalua si terminaron los cinco segundos de pausa del motor
  } else if (tiempoActual - tiempoAnteriorMotor >= 5000) { 
    //cambia el estado para reiniciar el giro en el sentido opuesto
    estadoMotor = (estadoMotor == 1) ? 2 : 0; tiempoAnteriorMotor = tiempoActual; 
  }

  //comprueba si transcurrio medio segundo para mostrar datos
  if (tiempoActual - ultimoTiempoDebug >= 500) {
    //imprime el estado de la matriz y la distancia en la consola
    Serial.println("Memoria de botones lista para mandar: " + estadoLaunchpad + " | Dist: " + String(distanciaGuardada));
    //actualiza el temporizador del monitor serie
    ultimoTiempoDebug = tiempoActual;
  }
}