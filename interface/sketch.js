//inicializa la configuración de red y las variables de diagnóstico para el sistema
let ipMadre = "192.168.1.95"; 
let ipHija = "192.168.1.90";  
let statusMadre = "BUSCANDO..."; let statusHija = "BUSCANDO...";

//organiza el banco de archivos multimedia y define los colores de cada categoría
let bancoDeSonidos = {
  'Beat': { archivos: ['beat/1.mp3', 'beat/2.mp3', 'beat/3.wav', 'beat/4.mp3'], color: [255, 71, 87] },
  'Bass': { archivos: ['bass/1.mp3', 'bass/2.mp3', 'bass/3.mp3', 'bass/4.mp3'], color: [46, 213, 115] },
  'Keys and mallets': { archivos: ['keys/1.mp3', 'keys/2.mp3', 'keys/3.mp3', 'keys/4.mp3'], color: [30, 144, 255] },
  'Synth and plug': { archivos: ['synth/1.mp3', 'synth/2.mp3', 'synth/3.mp3', 'synth/4.mp3'], color: [255, 165, 2] },
  'String and brass': { archivos: ['strings/1.mp3', 'strings/2.mp3', 'strings/3.mp3', 'strings/4.mp3'], color: [165, 94, 234] },
  'Drums': { archivos: ['drums/1.mp3', 'drums/2.mp3', 'drums/3.mp3', 'drums/4.mp3'], color: [255, 211, 42] },
  'FX': { archivos: ['fx/1.wav', 'fx/2.wav', 'fx/3.wav', 'fx/4.wav'], color: [72, 219, 251] },
  'Vox': { archivos: ['vox/1.wav', 'vox/2.wav', 'vox/3.wav', 'vox/4.wav'], color: [255, 107, 107] }
};

//declara los contenedores de audio y variables de estado para la simulación visual
let sonidosCargados = {};
let categorias = Object.keys(bancoDeSonidos);
let grabador, audioGrabado, capaTemporal, estadoGrabacion = 0; 
let walkers = [], simetria = 8, anguloRotacionGlobal = 0, PaletaBase;
let t1=0, t2=0, t3=0, prevT1=0, prevT2=0, prevT3=0;
let joyX=2048, joyY=2048, joySW=0, prevJoySW=0, potValue=2048, prevPotValue=2048; 

//establece las variables dinámicas del sensor ultrasónico y comportamiento de fondo
let distanciaGlobal = 100, distanciaSuavizada = 100; 
let colorFondoActual = 250, ratioLuz = 0;

//gestiona la máquina de estados del launchpad y el control de inactividad
let isLatched = new Array(32).fill(false);       
let estadoLaunchpadAnterior = "00000000000000000000000000000000";
let ultimoTiempoActividad = 0, enModoScreensaver = false;

//controla las variables fijas del menú interactivo y estados de pausa
let opcionMenu = 0;
let joyMoviendose = false;
let isPaused = false;

//evita la saturación de la red almacenando el último registro de color enviado
let ultimoColorEnviado = ""; 

//administra los chunks y estados para la exportación de video en tiempo real
let mediaRecorder;
let grabacionChunks = [];
let grabandoVideo = false;

//configura las dimensiones fijas y bases de color de la interfaz de usuario
const anchoPanelIzquierdo = 220;
const anchoPanelDerecho = 260;
let baseUI = 255; 

//precarga de forma estructurada los archivos apuntando al directorio raíz de sonidos
function preload() {
  soundFormats('mp3', 'wav'); 
  for (let cat in bancoDeSonidos) sonidosCargados[cat] = [];
  for (let cat in bancoDeSonidos) {
    for (let i = 0; i < 4; i++) {
      //se concatena la carpeta principal dinámicamente para mantener las rutas cortas en el objeto
      let rutaCompleta = 'sonidos/' + bancoDeSonidos[cat].archivos[i];
      sonidosCargados[cat][i] = loadSound(rutaCompleta);
    }
  }
}

//configura el entorno inicial del lienzo, sistemas de audio y variables del sistema
function setup() {
  let canvas = createCanvas(windowWidth, windowHeight);
  canvas.mousePressed(userStartAudio); 
  
  angleMode(DEGREES); 
  document.body.style.overflow = "hidden"; 
  document.body.style.backgroundColor = "#000000"; 
  textFont('Helvetica, Arial, sans-serif'); 
  
  PaletaBase = [color('#422680'), color('#660F56'), color('#AE2D68'), color('#F54952')];
  
  grabador = new p5.SoundRecorder(); 
  audioGrabado = new p5.SoundFile(); 
  capaTemporal = new p5.SoundFile(); 

  resetSketch();
  ultimoTiempoActividad = millis(); 
  iniciarConexionWiFi(); 
}

//ejecuta el bucle principal de renderizado y lógica de interacción del sistema
function draw() {
  verificarActividadContinua();
  manejarLogicaJoystick(); 

  //aplica un filtro ultrasónico para mitigar lecturas erróneas cuando se tapa el sensor
  if (distanciaGlobal > 100 && distanciaSuavizada < 15) {
    distanciaGlobal = 0; 
  }

  //suaviza la transición del valor de la distancia e interpola los colores de fondo
  distanciaSuavizada = lerp(distanciaSuavizada, distanciaGlobal, 0.05);
  
  //mapea los valores del fondo dinámico basándose en la proximidad del usuario
  colorFondoActual = map(distanciaSuavizada, 3, 50, 0, 250, true);
  ratioLuz = map(colorFondoActual, 0, 250, 1, 0); 
  baseUI = colorFondoActual < 125 ? 255 : 30; 

  //evalúa el estado de pausa para congelar o continuar la actualización del lienzo
  if (!isPaused) {
    push(); blendMode(BLEND); fill(colorFondoActual, colorFondoActual, colorFondoActual, 5); noStroke(); rect(0, 0, width, height); pop();

    //activa el salvapantallas si se supera el umbral de tiempo establecido sin actividad
    enModoScreensaver = (millis() - ultimoTiempoActividad > 10000); 
    if (enModoScreensaver) dibujarScreensaver(); else dibujarConsolaObra();
  } else {
    push(); blendMode(BLEND); fill(colorFondoActual, colorFondoActual, colorFondoActual, 10); noStroke(); rect(0, 0, width, height); pop();
  }

  //renderiza de manera condicional el indicador visual de captura de video activo
  if (grabandoVideo) dibujarIndicadorGrabandoVideo();
  
  //dibuja los paneles complementarios que componen la interfaz de control externa
  dibujarMiniConsolaIzquierda();
  dibujarMenuLateralDerecho(); 
}

//construye la interfaz izquierda mostrando el estado de reproducción de las pistas musicales
function dibujarMiniConsolaIzquierda() {
  push(); blendMode(BLEND);
  stroke(baseUI, 30); strokeWeight(0.5); line(anchoPanelIzquierdo, 40, anchoPanelIzquierdo, height - 40);
  textAlign(CENTER, CENTER); fill(baseUI, 180); noStroke(); textSize(10); textStyle(NORMAL); letterSpacing = 2; text("TRACKS ACTIVOS", anchoPanelIzquierdo / 2, 60);

  let startY = 110; let espaciadoCat = (height - 200) / 8; 

  //itera a través de las categorías de sonido para dibujar los indicadores de activación
  for (let c = 0; c < categorias.length; c++) {
    let cat = categorias[c]; let cY = startY + (c * espaciadoCat);
    textAlign(LEFT, CENTER); fill(baseUI, 120); textSize(9); noStroke(); text(cat.toUpperCase(), 30, cY - 18);
    
    let colorCat = bancoDeSonidos[cat].color;
    //itera sobre las cuatro variantes de cada grupo de sonido determinando su estado latched
    for (let v = 0; v < 4; v++) {
      let idx = c * 4 + v; let circSize = 8; let gap = 20; let bX = 35 + v * gap;
      if (isLatched[idx]) {
        fill(colorCat[0], colorCat[1], colorCat[2], 220); noStroke(); ellipse(bX, cY, circSize, circSize);
        noFill(); stroke(colorCat[0], colorCat[1], colorCat[2], 80); strokeWeight(1); ellipse(bX, cY, circSize + 8, circSize + 8);
      } else {
        noFill(); stroke(baseUI, 30); strokeWeight(1); ellipse(bX, cY, circSize, circSize);
      }
    }
  }

  //genera los indicadores de estado de red crípticos en la esquina inferior izquierda
  let cMadre = statusMadre === "CONECTADA OK" ? color(baseUI, 30) : color(255, 50, 50, 200);
  let cHija = statusHija === "CONECTADA OK" ? color(baseUI, 30) : color(255, 50, 50, 200);
  
  noStroke();
  fill(cMadre); ellipse(30, height - 30, 3, 3);
  fill(cHija);  ellipse(40, height - 30, 3, 3);

  pop();
}

//procesa las señales físicas del joystick de la placa madre para navegar por las opciones
function manejarLogicaJoystick() {
  if (joyY > 2800 && !joyMoviendose) { opcionMenu = (opcionMenu + 1) % 3; joyMoviendose = true; }
  else if (joyY < 1200 && !joyMoviendose) { opcionMenu = (opcionMenu - 1 + 3) % 3; joyMoviendose = true; }
  else if (joyY >= 1200 && joyY <= 2800) { joyMoviendose = false; }
  
  //detecta el flanco de subida en el pulsador integrado para ejecutar la acción seleccionada
  if (joySW === 1 && prevJoySW === 0) ejecutarOpcionMenu();
  prevJoySW = joySW;
}

//construye gráficamente el menú lateral derecho reflejando la navegación interactiva
function dibujarMenuLateralDerecho() {
  push(); blendMode(BLEND); let cX = width - (anchoPanelDerecho / 2);
  stroke(baseUI, 30); strokeWeight(0.5); line(width - anchoPanelDerecho, 40, width - anchoPanelDerecho, height - 40);
  textAlign(CENTER, CENTER); fill(baseUI, 180); noStroke(); textSize(10); textStyle(NORMAL); text("PANEL DE CONTROL", cX, 60);
  
  let opciones = [isPaused ? "REANUDAR VISUAL" : "PAUSAR VISUAL", "REINICIAR SISTEMA", grabandoVideo ? "DETENER VIDEO" : "GRABAR SESIÓN"];
  
  //itera sobre la lista de opciones para renderizar el botón seleccionado de forma destacada
  for (let i = 0; i < opciones.length; i++) {
    let yPos = 180 + (i * 70); 
    if (i === opcionMenu) {
      noFill(); stroke(baseUI, 150); strokeWeight(1); rect(cX - 80, yPos - 16, 160, 32, 20); 
          fill(baseUI, 255); noStroke(); textSize(11); text(opciones[i], cX, yPos);
    } else {
      fill(baseUI, 90); noStroke(); textSize(10); text(opciones[i], cX, yPos);
    }
  }
  
  fill(baseUI, 60); textSize(8); text("JOYSTICK: NAVEGAR   |   CLICK: ACCIÓN", cX, height - 40);
  pop();
}

//despacha los comandos interactivos según el índice activo de la opción del menú fijo
function ejecutarOpcionMenu() {
  if (opcionMenu === 0) { 
    isPaused = !isPaused; 
  } 
  else if (opcionMenu === 1) { 
    resetSketch(); 
    for (let cat in sonidosCargados) for (let s of sonidosCargados[cat]) if (s && s.isPlaying()) s.stop();
    if (audioGrabado && audioGrabado.isPlaying()) audioGrabado.stop(); 
    for (let i = 0; i < 32; i++) isLatched[i] = false;
  } 
  else if (opcionMenu === 2) { 
    toggleGrabacionVideo(); 
  } 
}

//conmuta el estado de la captura de video y audio combinando los flujos del canvas y p5.sound
function toggleGrabacionVideo() {
  if (!grabandoVideo) {
    try {
      let stream = document.querySelector('canvas').captureStream(30); let dest = getAudioContext().createMediaStreamDestination();
      p5.soundOut.output.connect(dest); let audioTrack = dest.stream.getAudioTracks()[0]; stream.addTrack(audioTrack);
      mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      mediaRecorder.ondataavailable = function(e) { if (e.data.size > 0) grabacionChunks.push(e.data); };
      mediaRecorder.onstop = function() {
        let blob = new Blob(grabacionChunks, { type: 'video/webm' }); let url = URL.createObjectURL(blob);
        let a = document.createElement('a'); a.href = url; a.download = `sesion_dj_generativa_${frameCount}.webm`; a.click();
        URL.revokeObjectURL(url); grabacionChunks = [];
      };
      mediaRecorder.start(); grabandoVideo = true;
    } catch (error) { console.error("Error al iniciar grabación:", error); }
  } else { mediaRecorder.stop(); grabandoVideo = false; }
}

//dibuja una alerta intermitente en la parte superior central cuando la grabación está corriendo
function dibujarIndicadorGrabandoVideo() {
  let centroEspacioLibre = anchoPanelIzquierdo + (width - anchoPanelDerecho - anchoPanelIzquierdo) / 2;
  push(); blendMode(BLEND); fill(255, 50, 50, sin(frameCount * 0.1) * 200 + 55); noStroke(); ellipse(centroEspacioLibre - 50, 60, 6, 6);
  fill(baseUI, 180); textSize(9); textAlign(LEFT, CENTER); textStyle(NORMAL); text("REC", centroEspacioLibre - 35, 60); pop();
}

//monitorea de forma constante si existen estímulos físicos o sonoros para mantener activo el sistema
function verificarActividadContinua() {
  let algunSonidoSuena = false; for (let cat in sonidosCargados) for (let s of sonidosCargados[cat]) if (s && s.isPlaying()) algunSonidoSuena = true;
  if (algunSonidoSuena || abs(joyX - 2048) > 300 || abs(joyY - 2048) > 300 || abs(potValue - prevPotValue) > 50 || joySW === 1 || t1 === 1 || t2 === 1 || t3 === 1) { ultimoTiempoActividad = millis(); }
  prevPotValue = potValue;
}

//gestiona el comportamiento autónomo del ecosistema de agentes durante el modo inactivo
function dibujarScreensaver() { actualizarColoresWalkers(true); for (let w of walkers) { w.update(); w.keepCentered(); w.edges(); } anguloRotacionGlobal += 0.2; renderizarCaleidoscopio(true); }

//actualiza la simulación visual principal aplicando los efectos de sensores interactivos en tiempo real
function dibujarConsolaObra() { manejarEfectosTouchPro(); actualizarColoresWalkers(false); for (let w of walkers) { w.update(); w.keepCentered(); w.edges(); } simetria = 8; anguloRotacionGlobal += 0.3; renderizarCaleidoscopio(false); dibujarHUDTouch(); }

//declara las variables internas para el suavizado y la gestión de la iluminación led perimetral
let rgbLedFisico = [255, 255, 255];
let indiceColorLed = 0;
let ultimoCambioLed = 0;
let stringColorEnviado = ""; 
let ultimoEnvioRed = 0;

//determina dinámicamente la paleta de colores cromática de acuerdo con las pistas de audio activas
function actualizarColoresWalkers(esScreensaver) {
  let paletaActiva = [];
  if (!esScreensaver) {
    for (let f = 0; f < categorias.length; f++) { 
      let cat = categorias[f]; 
      for (let c = 0; c < 4; c++) { 
        if (sonidosCargados[cat][c] && sonidosCargados[cat][c].isPlaying()) {
          paletaActiva.push(bancoDeSonidos[cat].color); 
        } 
      } 
    }
  }

  //asigna los objetivos de iluminación rgb y suaviza las transiciones cromáticas de la luz física
  let targetR = 255, targetG = 255, targetB = 255; 
  
  if (!esScreensaver && paletaActiva.length > 0) {
    if (millis() - ultimoCambioLed > 2500) {
      indiceColorLed = (indiceColorLed + 1) % paletaActiva.length;
      ultimoCambioLed = millis();
    }
    
    let colorObjetivo = paletaActiva[indiceColorLed];
    
    rgbLedFisico[0] = lerp(rgbLedFisico[0], colorObjetivo[0], 0.06);
    rgbLedFisico[1] = lerp(rgbLedFisico[1], colorObjetivo[1], 0.06);
    rgbLedFisico[2] = lerp(rgbLedFisico[2], colorObjetivo[2], 0.06);
    
    targetR = Math.floor(rgbLedFisico[0]);
    targetG = Math.floor(rgbLedFisico[1]);
    targetB = Math.floor(rgbLedFisico[2]);

  } else if (!esScreensaver && paletaActiva.length === 0) {
    rgbLedFisico[0] = lerp(rgbLedFisico[0], 50, 0.05);
    rgbLedFisico[1] = lerp(rgbLedFisico[1], 50, 0.05);
    rgbLedFisico[2] = lerp(rgbLedFisico[2], 50, 0.05);
    targetR = Math.floor(rgbLedFisico[0]);
    targetG = Math.floor(rgbLedFisico[1]);
    targetB = Math.floor(rgbLedFisico[2]);
  } else {
    rgbLedFisico[0] = lerp(rgbLedFisico[0], 255, 0.05);
    rgbLedFisico[1] = lerp(rgbLedFisico[1], 255, 0.05);
    rgbLedFisico[2] = lerp(rgbLedFisico[2], 255, 0.05);
    targetR = Math.floor(rgbLedFisico[0]);
    targetG = Math.floor(rgbLedFisico[1]);
    targetB = Math.floor(rgbLedFisico[2]);
  }

  //despacha los datos cromáticos serializados hacia el hardware externo usando un limitador de tasa temporal
  if (millis() - ultimoEnvioRed > 100) {
    let colorActualStr = `${targetR},${targetG},${targetB}`;
    
    if (colorActualStr !== stringColorEnviado) {
      enviarColorALaPlaca(targetR, targetG, targetB);
      stringColorEnviado = colorActualStr;
    }
    ultimoEnvioRed = millis(); 
  }

  //aplica la paleta resultante a las propiedades físicas internas de los agentes autónomos
  let paletaWalkers = [];
  if (paletaActiva.length === 0) {
    paletaWalkers = PaletaBase;
  } else {
    for(let col of paletaActiva) paletaWalkers.push(color(col[0], col[1], col[2]));
  }

  for (let w of walkers) { 
    if (frameCount % 30 === 0) w.targetColor = random(paletaWalkers); 
    if (w.targetColor) w.c = lerpColor(w.c, w.targetColor, 0.05); 
    w.r = red(w.c); w.g = green(w.c); w.b = blue(w.c); 
  }
}

//genera transformaciones matriciales repetidas simulando la geometría reflexiva de un caleidoscopio
function renderizarCaleidoscopio(esScreensaver) {
  push(); blendMode(colorFondoActual > 125 ? MULTIPLY : SCREEN); 
  
  let centroEspacioLibre = anchoPanelIzquierdo + (width - anchoPanelDerecho - anchoPanelIzquierdo) / 2; 
  translate(centroEspacioLibre, height / 2); 
  
  let zoomBase = map(potValue, 0, 4095, 0.5, 1.5); 
  scale(zoomBase); 
  
  rotate(anguloRotacionGlobal); let anguloSimetria = 360 / simetria;
  for (let i = 0; i < simetria; i++) { push(); rotate(i * anguloSimetria); dibujarRedGenerativa(); pop(); push(); rotate(i * anguloSimetria); scale(1, -1); dibujarRedGenerativa(); pop(); }
  pop();
}

//traza las conexiones vectoriales dinámicas entre agentes basándose en umbrales de proximidad espacial
function dibujarRedGenerativa() {
  for (let i = 0; i < walkers.length; i++) {
    for (let j = i + 1; j < walkers.length; j++) {
      let d = dist(walkers[i].pos.x, walkers[i].pos.y, walkers[j].pos.x, walkers[j].pos.y);
      if (d < 75) { let opacidad = map(d, 0, 75, 100, 0); strokeWeight(0.8); stroke(lerp(walkers[i].r, 255 - walkers[i].r, ratioLuz), lerp(walkers[i].g, 255 - walkers[i].g, ratioLuz), lerp(walkers[i].b, 255 - walkers[i].b, ratioLuz), opacidad); line(walkers[i].pos.x, walkers[i].pos.y, walkers[j].pos.x, walkers[j].pos.y); }
    }
  }
  for (let w of walkers) w.display();
}

//modula la tasa de reproducción, volumen y secuencias de grabación basándose en pines capacitivos externos
function manejarEfectosTouchPro() {
  if (t3 == 1) { let scratchRate = sin(frameCount * 0.3) * 1.8; if (abs(scratchRate) < 0.1) scratchRate = 0.1; for (let cat in sonidosCargados) for (let s of sonidosCargados[cat]) if (s && s.isPlaying()) s.rate(scratchRate); if (estadoGrabacion === 2 && audioGrabado && audioGrabado.isPlaying()) audioGrabado.rate(scratchRate); } 
  else if (prevT3 == 1) { for (let cat in sonidosCargados) for (let s of sonidosCargados[cat]) if (s && s.isPlaying()) s.rate(1); if (audioGrabado && audioGrabado.isPlaying()) audioGrabado.rate(1); }
  prevT3 = t3; 

  if (t2 == 1) { outputVolume(0); } else { outputVolume(map(potValue, 0, 4095, 0, 1)); } prevT2 = t2;

  if (t1 == 1 && prevT1 == 0) { capaTemporal = new p5.SoundFile(); grabador.record(capaTemporal); estadoGrabacion = 1; }
  if (t1 == 0 && prevT1 == 1) {
    grabador.stop(); for (let i = 0; i < 32; i++) isLatched[i] = false; for (let cat in sonidosCargados) for (let s of sonidosCargados[cat]) if (s && s.isPlaying()) s.stop();
    setTimeout(() => { try { if (audioGrabado && audioGrabado.isPlaying()) audioGrabado.stop(); if (capaTemporal && capaTemporal.buffer && capaTemporal.duration() > 0.1) { audioGrabado = capaTemporal; audioGrabado.loop(); estadoGrabacion = 2; } else { estadoGrabacion = 0; } } catch (error) { estadoGrabacion = 0; } }, 300);
  }
  prevT1 = t1;
}

//despliega superposiciones de texto flotantes informando las alteraciones de audio en tiempo real
function dibujarHUDTouch() {
  let centroEspacioLibre = anchoPanelIzquierdo + (width - anchoPanelDerecho - anchoPanelIzquierdo) / 2; push(); blendMode(BLEND); textStyle(NORMAL);
  if (t2 == 1) { fill(255, 80, 80, 150); noStroke(); textSize(14); textAlign(CENTER, CENTER); text("MUTE DROP ACTIVO", centroEspacioLibre, 80); }
  if (t1 == 1) { fill(255, 50, 50, sin(frameCount * 0.1) * 200 + 55); noStroke(); ellipse(centroEspacioLibre - 60, 100, 6, 6); fill(baseUI, 180); textSize(10); textAlign(LEFT, CENTER); text("GRABANDO LOOP", centroEspacioLibre - 45, 100); } 
  else if (estadoGrabacion === 2 && t1 == 0) { noFill(); stroke(0, 200, 150, 100); strokeWeight(1); ellipse(centroEspacioLibre - 70, 100, 8, 8); fill(baseUI, 150); noStroke(); textSize(10); textAlign(LEFT, CENTER); text("LOOP EN REPRODUCCIÓN", centroEspacioLibre - 55, 100); }
  if (t3 == 1) { fill(baseUI, 120); noStroke(); textSize(12); textAlign(CENTER, CENTER); text("SCRATCH MODE", centroEspacioLibre, height - 70); } pop();
}

//decodifica y parsea las cadenas de telemetría entrantes provenientes de los servidores locales esp32
function interpretarMensajeUnificado(lineaCruda, origen) {
  if (!lineaCruda || lineaCruda === "ERROR") return; let d = lineaCruda.trim().split(",");
  if (origen === "MADRE" && d.length >= 7) { joyX = int(d[0]); joyY = int(d[1]); joySW = int(d[2]); potValue = int(d[3]); t1 = int(d[4]); t2 = int(d[5]); t3 = int(d[6]); ultimoTiempoActividad = millis(); } 
  else if (origen === "HIJA") {
    let botonesLimpio = d[0].replace(/[^01]/g, ""); 
    if (botonesLimpio.length === 32) {
      if (d.length >= 2) distanciaGlobal = int(d[1]); 
      if (botonesLimpio.includes("1")) ultimoTiempoActividad = millis(); 
      
      for (let i = 0; i < 32; i++) {
        let bitCrudo = botonesLimpio[i]; 
        let bitAnterior = estadoLaunchpadAnterior[i];
        
        if (bitCrudo === "1" && bitAnterior === "0") {
          let nombreCatActual = categorias[Math.floor(i / 4)]; 
          let numVar = i % 4; 
          let sonido = sonidosCargados[nombreCatActual][numVar];
          
          if (sonido && sonido.isLoaded()) {
            isLatched[i] = !isLatched[i];
            if (isLatched[i]) {
              mutearFilaRestante(nombreCatActual, numVar, i); 
              if (!sonido.isPlaying()) sonido.loop(); 
            } else {
              sonido.stop(); 
            }
          }
        }
      }
      estadoLaunchpadAnterior = botonesLimpio; 
    }
  }
}

//muta de forma exclusiva las variantes alternativas de una fila al conmutar un nuevo canal del launchpad
function mutearFilaRestante(cat, varianteActiva, indiceAbsoluto) {
  for (let v = 0; v < 4; v++) {
    let idxFila = Math.floor(indiceAbsoluto / 4) * 4 + v;
    if (idxFila !== indiceAbsoluto) { if (sonidosCargados[cat][v] && sonidosCargados[cat][v].isPlaying()) { sonidosCargados[cat][v].stop(); } isLatched[idxFila] = false; }
  }
}

//establece peticiones concurrentes mediante promesas asíncronas cíclicas para interrogar las telemetrías esp32
function iniciarConexionWiFi() {
  function pedirDatos() {
    Promise.all([fetch(`http://${ipMadre}/datos`).then(r => r.text()).catch(e => "ERROR"), fetch(`http://${ipHija}/datos`).then(r => r.text()).catch(e => "ERROR")])
    .then(respuestas => {
      let dataMadre = respuestas[0]; let dataHija = respuestas[1];
      if (dataMadre !== "ERROR") { statusMadre = "CONECTADA OK"; interpretarMensajeUnificado(dataMadre, "MADRE"); } else { statusMadre = "ERROR/REINTENTANDO"; }
      if (dataHija !== "ERROR") { statusHija = "CONECTADA OK"; interpretarMensajeUnificado(dataHija, "HIJA"); } else { statusHija = "ERROR/REINTENTANDO"; }
      setTimeout(pedirDatos, 20); 
    });
  }
  pedirDatos();
}

//reinicia estructuralmente el arreglo de agentes dinámicos posicionándolos aleatoriamente en el origen
function resetSketch() { walkers = []; for (let i = 0; i < 15; i++) walkers.push(new Walker(random(-20, 20), random(-20, 20), random(PaletaBase))); }

//abstrae la simulación física de un agente autónomo basado en campos de fuerza perlin y confinamiento radial
class Walker {
  constructor(x, y, c) { this.pos = createVector(x, y); this.vel = p5.Vector.random2D(); this.t = random(1000); this.c = c; this.targetColor = c; this.r = red(c); this.g = green(c); this.b = blue(c); }
  //actualiza el vector de posición sumando la aceleración inducida por el mapa de ruido perlin
  update() { let angle = noise(this.pos.x * 0.005, this.pos.y * 0.005, this.t) * TWO_PI * 2; this.vel.add(p5.Vector.fromAngle(angle).mult(0.4)).limit(2.5); this.pos.add(this.vel); this.t += 0.01; }
  //aplica una aceleración centrípeta leve hacia el origen geométrico para centralizar la red generativa
  keepCentered() { this.vel.add(p5.Vector.sub(createVector(0, 0), this.pos).mult(0.0020)); }
  //evalúa los límites periféricos circulares y calcula fuerzas vectoriales inversas de rebote elástico
  edges() { let radioMax = min(width - anchoPanelDerecho - anchoPanelIzquierdo, height) / 2 - 50; if (dist(0, 0, this.pos.x, this.pos.y) > radioMax) { let pushBack = p5.Vector.fromAngle(atan2(-this.pos.y, -this.pos.x)); pushBack.mult(0.5); this.vel.add(pushBack); } }
  //dibuja el nodo estructural primario en la pantalla adaptando su tonalidad al contraste del entorno
  display() { strokeWeight(1); stroke(lerp(150, 255 - 150, ratioLuz), lerp(150, 255 - 150, ratioLuz), lerp(255, 255 - 255, ratioLuz), 200); point(this.pos.x, this.pos.y); }
}

//recalcula el tamaño del lienzo de forma dinámica al ocurrir eventos de redimensionamiento de ventana
function windowResized() { resizeCanvas(windowWidth, windowHeight); }

//despacha peticiones asíncronas no bloqueantes vía get para actualizar el hardware led rgb de la placa física
function enviarColorALaPlaca(r, g, b) {
  let url = `http://${ipMadre}/rgb?r=${r}&g=${g}&b=${b}`;
  fetch(url).catch(e => {
    //captura errores de red de manera silenciosa para impedir interrupciones en el bucle del renderizado
  });
}