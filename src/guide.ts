/**
 * Página «Cómo funciona» / «How it works».
 * Un solo origen para la vista de la app (GuideView) y para el HTML estático que se
 * genera al compilar (vite.config.ts), así lo que ven los buscadores y las redes es
 * exactamente lo que ve la gente.
 */
export const SITE = 'https://waveloop.nachodiaz.es'

export interface GuideBlock {
  h: string
  p?: string[]
  list?: string[]
  steps?: string[]
}
export interface Guide {
  lang: 'es' | 'en'
  path: string
  /** <title> y og:title */
  title: string
  /** meta description y og:description (≈150 caracteres) */
  description: string
  h1: string
  intro: string
  cta: string
  blocks: GuideBlock[]
  faqTitle: string
  faq: { q: string; a: string }[]
}

export const GUIDES: Record<'es' | 'en', Guide> = {
  es: {
    lang: 'es',
    path: '/como-funciona',
    title: 'Cómo funciona WaveLoop: bucles A/B y velocidad sin cambiar el tono',
    description:
      'Aprende a marcar un trozo de canción, repetirlo sin cortes y bajarle la velocidad sin cambiar el tono para practicar guitarra, bajo, piano o batería.',
    h1: 'Cómo funciona WaveLoop',
    intro:
      'WaveLoop es un reproductor para practicar música. Abres una canción de tu dispositivo, marcas el trozo que te cuesta, lo repites en bucle y le bajas la velocidad sin que cambie el tono. Funciona en el navegador, gratis y sin cuenta.',
    cta: 'Abrir WaveLoop',
    blocks: [
      {
        h: 'Para qué sirve',
        list: [
          'Sacar de oído un solo de guitarra o una línea de bajo nota a nota.',
          'Repetir un pasaje difícil de piano hasta que salga limpio.',
          'Practicar un fill de batería a tempo lento y subirlo poco a poco.',
          'Transcribir una melodía o unos acordes sin perder el tono original.',
          'Ensayar coreografías o cantar encima de un trozo concreto.',
        ],
      },
      {
        h: 'Paso a paso',
        steps: [
          'Abre una canción desde tu dispositivo (MP3, M4A, AAC, WAV, FLAC u OGG; lo que tu navegador sepa reproducir). Si solo quieres probar, usa la canción de ejemplo.',
          'Marca el trozo arrastrando por la regla de tiempo, la franja de arriba de la onda. También puedes mantener pulsado sobre la onda un momento y arrastrar (en el móvil, así), arrastrar con Mayús, o hacer doble clic (doble toque en el móvil), dejarlo pulsado y arrastrar: A queda donde pulsas y B donde sueltas. Al soltar, el trozo empieza a sonar en bucle. Arrastrando la onda te mueves por la canción.',
          'Ajusta el inicio (A) y el final (B) arrastrando los selectores. Si acercas la onda, el ajuste es más fino; tocando A o B tienes pasos de 1, 10 y 100 milisegundos.',
          'Elige la velocidad: 90, 80, 70 %… o con − y + de uno en uno, entre el 25 y el 150 %. El tono no cambia.',
          'Guarda el trozo con un nombre («Solo», «Puente», «Intro») para volver a él cuando quieras.',
        ],
      },
      {
        h: 'Más lento sin cambiar el tono',
        p: [
          'Al bajar la velocidad de un audio normal, el tono también baja y la canción deja de sonar en su tonalidad. WaveLoop estira el sonido en el tiempo sin tocar la altura de las notas, así que al 70 % sigues tocando en el mismo tono que la grabación.',
          'El bucle se prepara por adelantado a la velocidad que elijas, para que el salto del final al principio no tenga cortes.',
        ],
      },
      {
        h: 'Entrenamiento: de lento a tempo real',
        p: [
          'Con «Entrenamiento», WaveLoop empieza a la velocidad que tengas puesta y la sube un poco cada pocas repeticiones (por ejemplo, +5 % cada 2 vueltas) hasta llegar al 100 %. El plan se cambia con el engranaje de la tarjeta de velocidad.',
        ],
      },
      {
        h: 'Afinación de referencia',
        p: [
          'Si la grabación no está afinada en La 440 Hz, o tu instrumento está en 432 o 442 Hz, puedes cambiar la referencia sin tocar la velocidad. Está en «Más».',
        ],
      },
      {
        h: 'Tus canciones no salen de tu dispositivo',
        p: [
          'WaveLoop no sube nada a ningún servidor: el audio se abre y se procesa en tu navegador, y las canciones y bucles se guardan solo en tu dispositivo. No hay cuenta, ni anuncios, ni cookies; solo estadísticas anónimas de uso que puedes desactivar en Ajustes.',
          'Puedes exportar tus bucles a un archivo para pasarlos a otro dispositivo (sin el audio).',
        ],
      },
      {
        h: 'Funciona sin conexión y se puede instalar',
        p: [
          'Después de la primera visita, WaveLoop funciona sin internet. Puedes instalarlo en el móvil o en el ordenador desde el navegador («Añadir a pantalla de inicio» o «Instalar») y abrir canciones con él directamente.',
        ],
      },
      {
        h: 'Con teclado',
        p: [
          'Espacio reproduce y pausa, I y O ponen A y B donde está el cabezal, L activa la repetición, las flechas mueven el cabezal y cambian la velocidad, y + y − acercan la onda. La lista completa está en Atajos de teclado.',
        ],
      },
    ],
    faqTitle: 'Preguntas frecuentes',
    faq: [
      { q: '¿Es gratis?', a: 'Sí. WaveLoop es gratis, sin cuenta y sin anuncios.' },
      {
        q: '¿Se suben mis canciones a internet?',
        a: 'No. Las canciones se abren y se guardan solo en tu dispositivo. WaveLoop no tiene servidor que las reciba.',
      },
      {
        q: '¿Cambia el tono al bajar la velocidad?',
        a: 'No. La velocidad va del 25 al 150 % y el tono se mantiene. Si quieres cambiar la afinación, se hace aparte y sin tocar el tempo.',
      },
      {
        q: '¿Qué formatos de audio acepta?',
        a: 'Los que tu navegador sepa reproducir: normalmente MP3, M4A/AAC, WAV, FLAC y OGG.',
      },
      {
        q: '¿Funciona en el móvil?',
        a: 'Sí, en Android y iPhone desde el navegador, y se puede instalar como una app.',
      },
      {
        q: '¿Puedo usarlo con vídeos de YouTube?',
        a: 'De momento no. WaveLoop trabaja con archivos de audio de tu dispositivo.',
      },
      {
        q: '¿Puedo tener varios bucles en la misma canción?',
        a: 'Sí, tantos como quieras, cada uno con su nombre. Suena uno cada vez.',
      },
    ],
  },
  en: {
    lang: 'en',
    path: '/how-it-works',
    title: 'How WaveLoop works: A/B loops and slow down music without changing pitch',
    description:
      'Mark part of a song, loop it seamlessly and slow it down without changing the pitch to practise guitar, bass, piano or drums. Free, in your browser.',
    h1: 'How WaveLoop works',
    intro:
      'WaveLoop is a practice player for musicians. Open a song from your device, mark the part you are working on, loop it and slow it down without changing the pitch. It runs in your browser, free and with no account.',
    cta: 'Open WaveLoop',
    blocks: [
      {
        h: 'What it is for',
        list: [
          'Learning a guitar solo or a bass line by ear, note by note.',
          'Repeating a tricky piano passage until it comes out clean.',
          'Practising a drum fill slowly and building up the tempo.',
          'Transcribing a melody or chords without losing the original key.',
          'Rehearsing choreography or singing over one specific section.',
        ],
      },
      {
        h: 'Step by step',
        steps: [
          'Open a song from your device (MP3, M4A, AAC, WAV, FLAC or OGG; whatever your browser can play). To just try it, use the example song.',
          'Mark the section by dragging along the time ruler, the strip above the waveform. You can also press and hold on the waveform for a moment, then drag (that is how it works on a phone), drag with Shift, or double-click (double-tap on a phone), hold and drag: A stays where you press and B goes where you let go. When you let go, the section starts looping. Dragging the waveform moves through the song.',
          'Adjust the start (A) and end (B) by dragging the handles. Zoom in on the waveform for finer control; tap A or B for 1, 10 and 100 millisecond steps.',
          'Pick a speed: 90, 80, 70 %… or use − and + one step at a time, from 25 to 150 %. The pitch stays the same.',
          'Save the section with a name ("Solo", "Bridge", "Intro") to come back to it whenever you like.',
        ],
      },
      {
        h: 'Slower without changing the pitch',
        p: [
          'Slowing down ordinary audio also lowers the pitch, so the song drifts out of its key. WaveLoop stretches the sound in time without changing the notes, so at 70 % you still play in the same key as the recording.',
          'The loop is prepared in advance at the speed you choose, so the jump from the end back to the start has no gaps.',
        ],
      },
      {
        h: 'Training: from slow to full tempo',
        p: [
          'With "Training", WaveLoop starts at your current speed and raises it a little every few repeats (for example +5 % every 2 loops) until it reaches 100 %. Change the plan with the gear on the speed card.',
        ],
      },
      {
        h: 'Reference tuning',
        p: [
          'If the recording is not tuned to A 440 Hz, or your instrument is at 432 or 442 Hz, you can change the reference without changing the speed. It is under "More".',
        ],
      },
      {
        h: 'Your songs stay on your device',
        p: [
          'WaveLoop uploads nothing: audio is opened and processed in your browser, and songs and loops are stored only on your device. No account, no ads, no cookies; only anonymous usage statistics that you can turn off in Settings.',
          'You can export your loops to a file to move them to another device (without the audio).',
        ],
      },
      {
        h: 'Works offline and can be installed',
        p: [
          'After the first visit, WaveLoop works without an internet connection. Install it on your phone or computer from the browser ("Add to Home Screen" or "Install") and open songs with it directly.',
        ],
      },
      {
        h: 'With a keyboard',
        p: [
          'Space plays and pauses, I and O set A and B at the playhead, L toggles looping, the arrow keys move the playhead and change the speed, and + and − zoom the waveform. The full list is in Keyboard shortcuts.',
        ],
      },
    ],
    faqTitle: 'Frequently asked questions',
    faq: [
      { q: 'Is it free?', a: 'Yes. WaveLoop is free, with no account and no ads.' },
      {
        q: 'Are my songs uploaded to the internet?',
        a: 'No. Songs are opened and stored only on your device. WaveLoop has no server to receive them.',
      },
      {
        q: 'Does the pitch change when I slow it down?',
        a: 'No. Speed goes from 25 to 150 % and the pitch stays the same. Changing the tuning is a separate control that does not affect the tempo.',
      },
      {
        q: 'Which audio formats does it support?',
        a: 'Whatever your browser can play: usually MP3, M4A/AAC, WAV, FLAC and OGG.',
      },
      { q: 'Does it work on phones?', a: 'Yes, on Android and iPhone in the browser, and it can be installed like an app.' },
      { q: 'Can I use it with YouTube videos?', a: 'Not for now. WaveLoop works with audio files on your device.' },
      {
        q: 'Can I have several loops in the same song?',
        a: 'Yes, as many as you like, each with its own name. One plays at a time.',
      },
    ],
  },
}

/** Datos estructurados de la app (schema.org), para la portada y la guía. */
export function appJsonLd(lang: 'es' | 'en') {
  const g = GUIDES[lang]
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'WaveLoop',
    url: `${SITE}/`,
    description: g.description,
    applicationCategory: 'MultimediaApplication',
    applicationSubCategory: lang === 'es' ? 'Práctica musical' : 'Music practice',
    operatingSystem: 'Web, Android, iOS, Windows, macOS, Linux',
    browserRequirements: 'Requires JavaScript and Web Audio',
    inLanguage: ['es', 'en'],
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    image: `${SITE}/og.jpg`,
    screenshot: `${SITE}/screens/wide.png`,
    featureList:
      lang === 'es'
        ? [
            'Bucles A/B sin cortes',
            'Velocidad del 25 al 150 % sin cambiar el tono',
            'Entrenamiento: sube la velocidad sola cada pocas repeticiones',
            'Cambio de afinación de referencia (432, 440, 442 Hz…)',
            'Varios bucles con nombre por canción, exportables',
            'Funciona sin conexión; el audio no sale del dispositivo',
          ]
        : [
            'Seamless A/B loops',
            'Speed from 25 to 150 % without changing pitch',
            'Training: speed rises by itself every few repeats',
            'Reference tuning change (432, 440, 442 Hz…)',
            'Several named loops per song, exportable',
            'Works offline; audio never leaves the device',
          ],
    author: { '@type': 'Person', name: 'Nacho Díaz', url: 'https://nachodiaz.es' },
  }
}

export function faqJsonLd(g: Guide) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: g.lang,
    mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
}
