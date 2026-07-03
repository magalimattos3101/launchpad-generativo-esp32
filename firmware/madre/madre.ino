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

//asigna los pines del joystick y del potenciometro
const int pinJoyX = 35, pinJoyY = 34, pinJoySW = 32, pinPot = 36;
//asigna los pines de los sensores capacitivos
const int pinT1 = 13, pinT2 = 12, pinT3 = 27;
//asigna los pines correspondientes al led rgb
const int pinR = 25, pinG = 26, pinB = 19;
//prepara la cadena de texto para enviar los datos
String datosMadre = "0,0,0,0,0,0,0";

//establece el limite de sensibilidad para los toques
const int UMBRAL_TOUCH = 500; 

//configura los parametros iniciales de la placa
void setup() {
  //inicia la comunicacion por el monitor serie
  Serial.begin(115200);
  //configura el boton del joystick como entrada pullup
  pinMode(pinJoySW, INPUT_PULLUP);
  //configura el pin rojo como salida
  pinMode(pinR, OUTPUT); 
  //configura el pin verde como salida
  pinMode(pinG, OUTPUT); 
  //configura el pin azul como salida
  pinMode(pinB, OUTPUT);
  
  //inicia la conexion con el router
  WiFi.begin(ssid, password);
  //evalua si la placa sigue desconectada
  while (WiFi.status() != WL_CONNECTED) {
    //pausa medio segundo antes de volver a intentar
    delay(500);
    //imprime un punto en la consola
    Serial.print(".");
  }
  //anuncia que la conexion fue exitosa
  Serial.print("Conectado! IP: ");
  //imprime la direccion ip otorgada por el router
  Serial.println(WiFi.localIP()); 
  
  //crea la ruta web para compartir los sensores
  server.on("/datos", []() { 
    //permite el acceso desde cualquier pagina web
    server.sendHeader("Access-Control-Allow-Origin", "*"); 
    //envia los datos almacenados en formato de texto
    server.send(200, "text/plain", datosMadre); 
  });

  //crea la ruta web para recibir comandos de color
  server.on("/rgb", manejarColorRGB);

  //arranca el servidor web
  server.begin();
}

//repite las instrucciones continuamente
void loop() {
  //atiende las peticiones que llegan al servidor
  server.handleClient();
  
  //lee la posicion horizontal del joystick
  int x = analogRead(pinJoyX);
  //lee la posicion vertical del joystick
  int y = analogRead(pinJoyY);
  //evalua si el boton del joystick esta presionado
  int sw = (digitalRead(pinJoySW) == LOW) ? 1 : 0; 
  //lee el voltaje del potenciometro y lo invierte
  int pot = 4095 - analogRead(pinPot);
  
  //evalua si el primer touch detecta un dedo
  int t1 = (touchRead(pinT1) < UMBRAL_TOUCH) ? 1 : 0; 
  //evalua si el segundo touch detecta un dedo
  int t2 = (touchRead(pinT2) < UMBRAL_TOUCH) ? 1 : 0;
  //evalua si el tercer touch detecta un dedo
  int t3 = (touchRead(pinT3) < UMBRAL_TOUCH) ? 1 : 0;

  //empaqueta los valores cruzando los ejes del joystick
  datosMadre = String(y) + "," + String(x) + "," + String(sw) + "," + String(pot) + "," + String(t1) + "," + String(t2) + "," + String(t3);
  
  //espera treinta milisegundos para estabilizar las lecturas
  delay(30);
}

//procesa la llegada de un nuevo color por red
void manejarColorRGB() {
  //habilita los permisos de seguridad para el navegador
  server.sendHeader("Access-Control-Allow-Origin", "*");
  
  //verifica que la peticion contenga los tres colores
  if (server.hasArg("r") && server.hasArg("g") && server.hasArg("b")) {
    //convierte el parametro rojo a numero entero
    int r = server.arg("r").toInt();
    //convierte el parametro verde a numero entero
    int g = server.arg("g").toInt();
    //convierte el parametro azul a numero entero
    int b = server.arg("b").toInt();

    //aplica la intensidad correspondiente al color rojo
    analogWrite(pinR, r);
    //aplica la intensidad correspondiente al color verde
    analogWrite(pinG, g);
    //aplica la intensidad correspondiente al color azul
    analogWrite(pinB, b);

    //confirma la recepcion exitosa del color
    server.send(200, "text/plain", "Color actualizado");
  } else {
    //avisa que la peticion llego incompleta
    server.send(400, "text/plain", "Faltan parametros de color");
  }
}