const valores = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 });
const fechas = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeZone: 'UTC' });

export function crearGraficaHistorial(canvas) {
  const ctx = canvas.getContext('2d');
  let serie = [];

  function dibujar() {
    const ancho = canvas.clientWidth;
    const alto = canvas.clientHeight;
    if (!ctx || !ancho || !alto || !serie.length) return;

    const escala = window.devicePixelRatio || 1;
    canvas.width = Math.round(ancho * escala);
    canvas.height = Math.round(alto * escala);
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.font = '12px system-ui, sans-serif';

    let minimo = Infinity;
    let maximo = -Infinity;
    for (const punto of serie) {
      for (const valor of punto.valores) {
        minimo = Math.min(minimo, valor);
        maximo = Math.max(maximo, valor);
      }
    }
    const margen = (maximo - minimo) * .17 || Math.max(Math.abs(minimo) * .05, .01);
    const inferior = minimo - margen;
    const superior = maximo + margen;
    const marcas = Array.from({ length: 5 }, (_, i) => inferior + (superior - inferior) * i / 4);
    const izquierda = Math.max(...marcas.map(valor => ctx.measureText(valores.format(valor)).width)) + 12;
    const derecha = ancho - 12;
    const arriba = 9;
    const abajo = alto - 34;
    const x = indice => serie.length === 1 ? (izquierda + derecha) / 2 :
      izquierda + 10 + (derecha - izquierda - 20) * indice / (serie.length - 1);
    const y = valor => abajo - (abajo - arriba) * (valor - inferior) / (superior - inferior);

    ctx.strokeStyle = '#dce5dc';
    ctx.fillStyle = '#52635c';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const valor of marcas) {
      ctx.beginPath();
      ctx.moveTo(izquierda, y(valor));
      ctx.lineTo(derecha, y(valor));
      ctx.stroke();
      ctx.fillText(valores.format(valor), izquierda - 6, y(valor));
    }

    const saltos = Math.min(serie.length - 1, Math.max(1, Math.floor((derecha - izquierda) / 90)));
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    for (let i = 0; i <= saltos; i++) {
      const indice = saltos ? Math.round(i * (serie.length - 1) / saltos) : 0;
      const etiqueta = fechas.format(serie[indice].fecha);
      const mitad = ctx.measureText(etiqueta).width / 2;
      ctx.fillText(etiqueta, Math.min(ancho - mitad, Math.max(mitad, x(indice))), abajo + 10);
    }

    ctx.strokeStyle = '#176140';
    ctx.fillStyle = '#176140';
    if (serie[0].comparada && serie.length > 1) {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      serie.forEach((punto, indice) => ctx.lineTo(x(indice), y(punto.valores[0])));
      ctx.stroke();
    }
    const mostrarValores = serie[0].comparada && serie.length <= Math.floor((derecha - izquierda) / 54);
    ctx.textBaseline = 'bottom';
    serie.forEach((punto, indice) => {
      for (const valor of punto.valores) {
        ctx.beginPath();
        ctx.arc(x(indice), y(valor), 4, 0, Math.PI * 2);
        ctx.fill();
        if (mostrarValores) {
          const etiqueta = valores.format(valor);
          const mitad = ctx.measureText(etiqueta).width / 2;
          ctx.fillText(etiqueta, Math.min(ancho - mitad, x(indice)), Math.max(12, y(valor) - 7));
        }
      }
    });
  }

  new ResizeObserver(dibujar).observe(canvas);
  return (filas, nombre) => {
    serie = filas.slice().reverse().map(({ evaluacion, valores, mejor }) => ({
      fecha: new Date(evaluacion.fecha_realizacion),
      valores: mejor === null ? valores : [mejor],
      comparada: mejor !== null,
    }));
    canvas.setAttribute('aria-label', `Evolución de ${nombre}. ${serie.length === 1 ? 'Una evaluación.' : `${serie.length} evaluaciones, de la más antigua a la más reciente.`} Consulta «Ver fechas e intentos» para los valores exactos.`);
    dibujar();
  };
}
